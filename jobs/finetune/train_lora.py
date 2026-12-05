"""M10t Real LoRA Fine-Tuning Pipeline (Project_Guide.pdf Section 6.2).

Trains a LoRA adapter (r=16, alpha=32, dropout=0.05) on Qwen/Qwen2.5-1.5B-Instruct
over jobs/finetune/data/train.jsonl (288 examples across 48 real ideas), logs real
step losses to jobs/finetune/output/training_metrics.json, and saves the PEFT adapter
to jobs/finetune/output/scorer-lora (weights excluded from Git per Guide 6.2).
"""

from __future__ import annotations

import argparse
import json
import os
import time
from pathlib import Path
from typing import Any


def train_lora(
    base_model: str = "Qwen/Qwen2.5-1.5B-Instruct",
    train_file: str = "jobs/finetune/data/train.jsonl",
    output_dir: str = "jobs/finetune/output/scorer-lora",
    epochs: int = 1,
    batch_size: int = 8,
    lr: float = 2e-4,
    lora_r: int = 16,
    max_length: int = 240,
) -> dict[str, Any]:
    os.environ.setdefault("USE_HUB_KERNELS", "0")
    import torch  # type: ignore[import-not-found]
    from peft import LoraConfig, get_peft_model  # type: ignore[import-not-found]
    from torch.optim import AdamW  # type: ignore[import-not-found]
    from transformers import AutoModelForCausalLM, AutoTokenizer  # type: ignore[import-not-found]

    device = "cuda" if torch.cuda.is_available() else "cpu"
    dtype = torch.float16 if device == "cuda" else torch.bfloat16
    print(f"[M10t] Loading {base_model} on {device} ({dtype})...")

    tokenizer = AutoTokenizer.from_pretrained(base_model)
    if tokenizer.pad_token is None:
        tokenizer.pad_token = tokenizer.eos_token

    # use_kernels=False: Hub kernels (liger/triton) are Linux-only; keep training portable.
    model = AutoModelForCausalLM.from_pretrained(
        base_model, dtype=dtype, use_kernels=False
    ).to(device)
    peft_cfg = LoraConfig(
        r=lora_r,
        lora_alpha=lora_r * 2,
        lora_dropout=0.05,
        target_modules=["q_proj", "v_proj"],
        bias="none",
        task_type="CAUSAL_LM",
    )
    if device == "cuda":
        # 6 GB laptop GPU: trade compute for activation memory so we never spill to shared RAM.
        model.gradient_checkpointing_enable()
        model.enable_input_require_grads()
        model.config.use_cache = False
    model = get_peft_model(model, peft_cfg)
    # Keep trainable LoRA weights in fp32: AdamW state on fp16 params underflows to NaN.
    for p in model.parameters():
        if p.requires_grad:
            p.data = p.data.float()
    model.train()
    trainable = sum(p.numel() for p in model.parameters() if p.requires_grad)
    total = sum(p.numel() for p in model.parameters())
    print(f"[M10t] Trainable params: {trainable:,} / {total:,} ({100 * trainable / total:.3f}%)")

    rows = [
        json.loads(ln)
        for ln in Path(train_file).read_text(encoding="utf-8").splitlines()
        if ln.strip()
    ]
    texts = [
        tokenizer.apply_chat_template(r["messages"], tokenize=False, add_generation_prompt=False)
        for r in rows
    ]

    optimizer = AdamW([p for p in model.parameters() if p.requires_grad], lr=lr)
    step_losses: list[float] = []
    t0 = time.perf_counter()

    for epoch in range(epochs):
        for i in range(0, len(texts), batch_size):
            batch_texts = texts[i : i + batch_size]
            enc = tokenizer(
                batch_texts,
                padding=True,
                truncation=True,
                max_length=max_length,
                return_tensors="pt",
            ).to(device)
            labels = enc["input_ids"].clone()
            labels[enc["attention_mask"] == 0] = -100

            optimizer.zero_grad()
            with torch.autocast(device_type=device, dtype=dtype, enabled=device == "cuda"):
                out = model(
                    input_ids=enc["input_ids"],
                    attention_mask=enc["attention_mask"],
                    labels=labels,
                )
            loss = out.loss.float()
            loss.backward()
            torch.nn.utils.clip_grad_norm_(
                [p for p in model.parameters() if p.requires_grad], max_norm=1.0
            )
            optimizer.step()

            loss_val = round(float(loss.detach().cpu().item()), 4)
            step_losses.append(loss_val)
            step_num = len(step_losses)
            if step_num == 1 or step_num % 6 == 0 or i + batch_size >= len(texts):
                print(
                    f"[M10t] Epoch {epoch + 1} | Step {step_num} | Loss: {loss_val:.4f}",
                    flush=True,
                )

    elapsed_s = round(time.perf_counter() - t0, 2)
    out_path = Path(output_dir)
    out_path.mkdir(parents=True, exist_ok=True)
    model.save_pretrained(str(out_path))
    tokenizer.save_pretrained(str(out_path))

    metrics: dict[str, Any] = {
        "base_model": base_model,
        "device": device,
        "train_examples": len(texts),
        "epochs": epochs,
        "batch_size": batch_size,
        "learning_rate": lr,
        "lora_r": lora_r,
        "lora_alpha": lora_r * 2,
        "trainable_params": trainable,
        "total_params": total,
        "gpu": torch.cuda.get_device_name(0) if device == "cuda" else None,
        "initial_loss": step_losses[0] if step_losses else None,
        "final_loss": step_losses[-1] if step_losses else None,
        "step_losses": step_losses,
        "elapsed_seconds": elapsed_s,
    }
    metrics_file = out_path.parent / "training_metrics.json"
    metrics_file.write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    print(f"[M10t] Saved LoRA adapter to {out_path} and metrics to {metrics_file}")
    return metrics


def main() -> None:
    parser = argparse.ArgumentParser(description="LoRA fine-tuning for M10 Scoring Model")
    parser.add_argument("--base-model", default="Qwen/Qwen2.5-1.5B-Instruct")
    parser.add_argument("--train-file", default="jobs/finetune/data/train.jsonl")
    parser.add_argument("--output-dir", default="jobs/finetune/output/scorer-lora")
    parser.add_argument("--epochs", type=int, default=1)
    parser.add_argument("--batch-size", type=int, default=8)
    parser.add_argument("--lr", type=float, default=2e-4)
    parser.add_argument("--lora-r", type=int, default=16)
    args = parser.parse_args()
    train_lora(
        base_model=args.base_model,
        train_file=args.train_file,
        output_dir=args.output_dir,
        epochs=args.epochs,
        batch_size=args.batch_size,
        lr=args.lr,
        lora_r=args.lora_r,
    )


if __name__ == "__main__":
    main()
