"""M10t Offline LoRA Fine-Tuning Script (run on Colab/Kaggle GPU).

Settings recorded for reproducibility:
  base_model: Qwen/Qwen2.5-1.5B-Instruct
  lora_r: 16, lora_alpha: 32, lora_dropout: 0.05
  learning_rate: 2e-4, epochs: 3, batch_size: 4, grad_accum: 4
"""
from __future__ import annotations

import argparse


def main() -> None:
    parser = argparse.ArgumentParser(description="LoRA fine-tuning for M10 Scoring Model")
    parser.add_argument("--base-model", default="Qwen/Qwen2.5-1.5B-Instruct")
    parser.add_argument("--train-file", default="jobs/finetune/data/train.jsonl")
    parser.add_argument("--output-dir", default="jobs/finetune/output/scorer-lora")
    parser.add_argument("--epochs", type=int, default=3)
    parser.add_argument("--lr", type=float, default=2e-4)
    parser.add_argument("--lora-r", type=int, default=16)
    args = parser.parse_args()

    # Lazy imports so CPU-only CI environments do not fail on import
    from datasets import load_dataset  # type: ignore[import-not-found]
    from peft import LoraConfig  # type: ignore[import-not-found]
    from transformers import AutoModelForCausalLM, AutoTokenizer, TrainingArguments  # type: ignore[import-not-found]
    from trl import SFTTrainer  # type: ignore[import-not-found]

    dataset = load_dataset("json", data_files=args.train_file, split="train")
    tokenizer = AutoTokenizer.from_pretrained(args.base_model)
    model = AutoModelForCausalLM.from_pretrained(args.base_model, device_map="auto")

    peft_cfg = LoraConfig(
        r=args.lora_r,
        lora_alpha=args.lora_r * 2,
        lora_dropout=0.05,
        bias="none",
        task_type="CAUSAL_LM",
    )
    train_args = TrainingArguments(
        output_dir=args.output_dir,
        num_train_epochs=args.epochs,
        per_device_train_batch_size=4,
        gradient_accumulation_steps=4,
        learning_rate=args.lr,
        logging_steps=10,
        save_strategy="epoch",
        fp16=True,
    )
    trainer = SFTTrainer(
        model=model,
        train_dataset=dataset,
        peft_config=peft_cfg,
        args=train_args,
        processing_class=tokenizer,
    )
    trainer.train()
    merged = trainer.model.merge_and_unload()
    merged.save_pretrained(args.output_dir)
    tokenizer.save_pretrained(args.output_dir)


if __name__ == "__main__":
    main()
