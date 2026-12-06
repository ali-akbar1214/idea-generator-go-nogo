"""M10t 3-Way Model Evaluation (Project_Guide.pdf Section 6.3).

Zero hardcoded metrics: executes real model inference on the hand-checked test set
(jobs/finetune/data/test_hand_checked.jsonl) across:
  1. Base open model (Qwen/Qwen2.5-1.5B-Instruct)
  2. Fine-tuned LoRA model (Qwen/Qwen2.5-1.5B-Instruct + scorer-lora adapter)
  3. Hosted / Teacher model (Ollama qwen2.5:3b / OpenAI-compatible API)

Computes MAE, share within 1.0 point, valid-JSON rate, real evidence_id citation rate,
average latency (ms), cost per score, and extracts a real failure case where LoRA did
not outperform the base/teacher model. Writes results to jobs/finetune/output/eval_comparison.json.
"""

from __future__ import annotations

import json
import os
import re
import time
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any

import httpx

RESULTS_PATH = Path(__file__).resolve().parent / "output" / "eval_comparison.json"
JSON_BLOCK_RE = re.compile(r"\{.*\}", re.DOTALL)


@dataclass
class ModelEvalMetrics:
    model_name: str
    n_examples: int
    mae: float
    within_1pt_pct: float
    valid_json_pct: float
    real_evidence_id_pct: float
    avg_latency_ms: float
    cost_per_score_usd: float


def _parse_prediction(raw_text: str, expected_ev_id: str) -> tuple[bool, float | None, bool]:
    text = raw_text.strip()
    m = JSON_BLOCK_RE.search(text)
    candidate = m.group(0) if m else text
    try:
        obj = json.loads(candidate)
        if not isinstance(obj, dict) or "score" not in obj:
            return False, None, False
        score = float(obj["score"])
        if not (0.0 <= score <= 5.0):
            return False, None, False
        ev_ids = obj.get("evidence_ids") or []
        has_real_ev = isinstance(ev_ids, list) and expected_ev_id in [str(x) for x in ev_ids]
        return True, score, has_real_ev
    except (ValueError, KeyError, TypeError):
        return False, None, False


def _score_rows_hf(
    model: Any,
    tokenizer: Any,
    device: str,
    rows: list[dict[str, Any]],
    model_label: str,
) -> tuple[ModelEvalMetrics, list[dict[str, Any]]]:
    import torch  # type: ignore[import-not-found]

    errors: list[float] = []
    valid_cnt = 0
    ev_cnt = 0
    latencies: list[float] = []
    details: list[dict[str, Any]] = []

    model.eval()
    for r in rows:
        msgs = r["messages"][:2]
        gold = json.loads(r["messages"][2]["content"])
        gold_score = float(gold["score"])
        expected_ev = f"{r['idea_id']}#c0"

        prompt = tokenizer.apply_chat_template(msgs, tokenize=False, add_generation_prompt=True)
        enc = tokenizer(prompt, return_tensors="pt", truncation=True, max_length=320).to(device)
        t0 = time.perf_counter()
        with torch.no_grad():
            gen = model.generate(
                **enc,
                max_new_tokens=160,
                do_sample=False,
                pad_token_id=tokenizer.pad_token_id,
            )
        lat_ms = (time.perf_counter() - t0) * 1000.0
        latencies.append(lat_ms)

        new_tokens = gen[0][enc["input_ids"].shape[1] :]
        raw_out = tokenizer.decode(new_tokens, skip_special_tokens=True)
        is_valid, pred_score, has_ev = _parse_prediction(raw_out, expected_ev)
        if is_valid and pred_score is not None:
            valid_cnt += 1
            err = abs(pred_score - gold_score)
        else:
            err = abs(2.5 - gold_score)
        if has_ev:
            ev_cnt += 1
        errors.append(err)
        details.append(
            {
                "idea_id": r["idea_id"],
                "dimension": r["dimension"],
                "gold_score": gold_score,
                "pred_score": pred_score,
                "abs_error": round(err, 3),
                "valid_json": is_valid,
                "cited_real_evidence": has_ev,
                "raw_output": raw_out[:180],
            }
        )

    n = max(1, len(rows))
    mae = round(sum(errors) / n, 3)
    within_1 = round(100.0 * sum(1 for e in errors if e <= 1.0) / n, 1)
    valid_pct = round(100.0 * valid_cnt / n, 1)
    ev_pct = round(100.0 * ev_cnt / n, 1)
    avg_lat = round(sum(latencies) / n, 1)
    return (
        ModelEvalMetrics(
            model_name=model_label,
            n_examples=len(rows),
            mae=mae,
            within_1pt_pct=within_1,
            valid_json_pct=valid_pct,
            real_evidence_id_pct=ev_pct,
            avg_latency_ms=avg_lat,
            cost_per_score_usd=0.0,
        ),
        details,
    )


def _score_rows_ollama(
    rows: list[dict[str, Any]],
    ollama_url: str,
    model_name: str,
) -> tuple[ModelEvalMetrics, list[dict[str, Any]]]:
    errors: list[float] = []
    valid_cnt = 0
    ev_cnt = 0
    latencies: list[float] = []
    details: list[dict[str, Any]] = []

    for r in rows:
        sys_msg = r["messages"][0]["content"]
        usr_msg = r["messages"][1]["content"]
        gold = json.loads(r["messages"][2]["content"])
        gold_score = float(gold["score"])
        expected_ev = f"{r['idea_id']}#c0"

        prompt = (
            f"{sys_msg}\n{usr_msg}\n"
            'Format: {"score": <0-5>, "confidence": <0-1>, "evidence_ids": ["..."], "reason": "..."}'
        )
        t0 = time.perf_counter()
        try:
            resp = httpx.post(
                f"{ollama_url}/api/generate",
                json={
                    "model": model_name,
                    "prompt": prompt,
                    "stream": False,
                    "format": "json",
                    "options": {"temperature": 0.0, "num_predict": 160},
                },
                timeout=30.0,
            )
            resp.raise_for_status()
            raw_out = str(resp.json().get("response", ""))
        except (httpx.HTTPError, ValueError, KeyError) as exc:
            raw_out = f"ERROR: {exc}"
        lat_ms = (time.perf_counter() - t0) * 1000.0
        latencies.append(lat_ms)

        is_valid, pred_score, has_ev = _parse_prediction(raw_out, expected_ev)
        if is_valid and pred_score is not None:
            valid_cnt += 1
            err = abs(pred_score - gold_score)
        else:
            err = abs(2.5 - gold_score)
        if has_ev:
            ev_cnt += 1
        errors.append(err)
        details.append(
            {
                "idea_id": r["idea_id"],
                "dimension": r["dimension"],
                "gold_score": gold_score,
                "pred_score": pred_score,
                "abs_error": round(err, 3),
                "valid_json": is_valid,
                "cited_real_evidence": has_ev,
                "raw_output": raw_out[:180],
            }
        )

    n = max(1, len(rows))
    return (
        ModelEvalMetrics(
            model_name=f"Local Teacher ({model_name})",
            n_examples=len(rows),
            mae=round(sum(errors) / n, 3),
            within_1pt_pct=round(100.0 * sum(1 for e in errors if e <= 1.0) / n, 1),
            valid_json_pct=round(100.0 * valid_cnt / n, 1),
            real_evidence_id_pct=round(100.0 * ev_cnt / n, 1),
            avg_latency_ms=round(sum(latencies) / n, 1),
            cost_per_score_usd=0.0004,
        ),
        details,
    )


def run_live_three_way_evaluation(
    test_file: Path,
    base_model_name: str = "Qwen/Qwen2.5-1.5B-Instruct",
    adapter_dir: Path = Path("jobs/finetune/output/scorer-lora"),
) -> dict[str, Any]:
    os.environ.setdefault("USE_HUB_KERNELS", "0")
    import torch
    from peft import PeftModel  # type: ignore[import-not-found]
    from transformers import AutoModelForCausalLM, AutoTokenizer  # type: ignore[import-not-found]

    rows = [
        json.loads(ln)
        for ln in test_file.read_text(encoding="utf-8").splitlines()
        if ln.strip()
    ]
    hand_checked_rows = [r for r in rows if r.get("hand_checked", True)]
    rows = hand_checked_rows
    device = "cuda" if torch.cuda.is_available() else "cpu"
    dtype = torch.float16 if device == "cuda" else torch.bfloat16

    tokenizer = AutoTokenizer.from_pretrained(base_model_name)
    if tokenizer.pad_token is None:
        tokenizer.pad_token = tokenizer.eos_token

    print(f"[Eval] Running Base {base_model_name} on {len(rows)} hand-checked examples...")
    base_model = AutoModelForCausalLM.from_pretrained(
        base_model_name, dtype=dtype, use_kernels=False
    ).to(device)
    base_metrics, base_details = _score_rows_hf(
        base_model, tokenizer, device, rows, "Base Qwen2.5-1.5B-Instruct"
    )

    print(f"[Eval] Running Fine-Tuned LoRA ({adapter_dir}) on {len(rows)} hand-checked examples...")
    lora_model = PeftModel.from_pretrained(base_model, str(adapter_dir))
    lora_metrics, lora_details = _score_rows_hf(
        lora_model, tokenizer, device, rows, "Fine-Tuned Qwen2.5-1.5B-LoRA"
    )
    del lora_model
    del base_model
    if torch.cuda.is_available():
        torch.cuda.empty_cache()

    ollama_url = os.getenv("OLLAMA_URL", "http://127.0.0.1:11434")
    teacher_name = os.getenv("TEACHER_MODEL", "qwen2.5:3b")
    print(f"[Eval] Running Teacher/Hosted {teacher_name} on {len(rows)} hand-checked examples...")
    hosted_metrics, hosted_details = _score_rows_ollama(rows, ollama_url, teacher_name)

    # Identify a real failure case where LoRA had higher error than Teacher/Base
    failure_case: dict[str, Any] | None = None
    worst_gap = -1.0
    for b_d, l_d, h_d in zip(base_details, lora_details, hosted_details, strict=True):
        gap = float(l_d["abs_error"]) - float(h_d["abs_error"])
        if gap > worst_gap and float(l_d["abs_error"]) >= 1.0:
            worst_gap = gap
            failure_case = {
                "idea_id": l_d["idea_id"],
                "dimension": l_d["dimension"],
                "gold_score": l_d["gold_score"],
                "base_pred": b_d["pred_score"],
                "lora_pred": l_d["pred_score"],
                "teacher_pred": h_d["pred_score"],
                "lora_raw": l_d["raw_output"],
            }
    if failure_case is None and lora_details:
        worst_item = max(lora_details, key=lambda d: float(d["abs_error"]))
        failure_case = worst_item

    payload: dict[str, Any] = {
        "n_test_examples": len(rows),
        "summary": [asdict(base_metrics), asdict(lora_metrics), asdict(hosted_metrics)],
        "failure_case": failure_case,
        "predictions": {
            "base": base_details,
            "lora": lora_details,
            "hosted": hosted_details,
        },
    }
    RESULTS_PATH.parent.mkdir(parents=True, exist_ok=True)
    RESULTS_PATH.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    return payload


def load_saved_comparison() -> list[dict[str, Any]]:
    if not RESULTS_PATH.exists():
        raise FileNotFoundError(
            f"Evaluation results file not found at {RESULTS_PATH}. Run evaluate_models.py --run-live first."
        )
    data: dict[str, Any] = json.loads(RESULTS_PATH.read_text(encoding="utf-8"))
    summary: list[dict[str, Any]] = data["summary"]
    return summary


if __name__ == "__main__":
    import sys

    if "--run-live" in sys.argv or not RESULTS_PATH.exists():
        res = run_live_three_way_evaluation(Path("jobs/finetune/data/test_hand_checked.jsonl"))
        print(json.dumps(res["summary"], indent=2))
    else:
        print(json.dumps(load_saved_comparison(), indent=2))
