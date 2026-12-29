# main.py
# Local LLM inference engine CLI using HuggingFace Transformers.

import argparse
import sys
from typing import Optional

import torch
from transformers import pipeline

from model_loader import ModelLoader


def build_chat_prompt(system_prompt: str, history: list[dict[str, str]]) -> list[dict[str, str]]:
    """Construct a chat-formatted message list from system message and conversation history."""
    messages = []
    if system_prompt:
        messages.append({"role": "system", "content": system_prompt})
    for turn in history:
        messages.append({"role": turn["role"], "content": turn["content"]})
    return messages


def generate_response(
    model_path: str,
    prompt: str,
    system_prompt: str,
    max_new_tokens: int,
    temperature: float,
    top_p: float,
    top_k: int,
    repetition_penalty: float,
    loader: Optional[ModelLoader] = None,
    history: Optional[list[dict[str, str]]] = None,
    use_chat_template: bool = True,
) -> str:
    """Load model (if not already loaded) and generate a response."""
    if loader is None:
        loader = ModelLoader(model_path)
    model, tokenizer = loader.load()

    if use_chat_template:
        messages = build_chat_prompt(system_prompt, history or [])
        messages.append({"role": "user", "content": prompt})
        chat_prompt = tokenizer.apply_chat_template(
            messages, tokenize=False, add_generation_prompt=True
        )
    else:
        chat_prompt = prompt

    generator = pipeline(
        "text-generation",
        model=model,
        tokenizer=tokenizer,
    )

    output = generator(
        chat_prompt,
        max_new_tokens=max_new_tokens,
        do_sample=True,
        temperature=temperature,
        top_p=top_p,
        top_k=top_k,
        repetition_penalty=repetition_penalty,
        pad_token_id=tokenizer.eos_token_id,
    )

    generated_text = output[0]["generated_text"]

    if use_chat_template and generated_text.startswith(chat_prompt):
        generated_text = generated_text[len(chat_prompt):].strip()

    return generated_text


def interactive_loop(args: argparse.Namespace) -> None:
    """Run an interactive chat loop with the local model."""
    print("=" * 60)
    print("  Local LLM Engine")
    print(f"  Model: {args.model_path}")
    print("=" * 60)
    print()

    if args.system_prompt:
        print(f"  System prompt: {args.system_prompt[:80]}...")
        print()

    loader = ModelLoader(args.model_path, quantization=args.quantization)
    history: list[dict[str, str]] = []

    while True:
        try:
            user_input = input("\n[You]: ").strip()
        except (KeyboardInterrupt, EOFError):
            print("\n[Session ended]")
            break

        if not user_input:
            continue

        if user_input.lower() in ("/quit", "/exit", "/q"):
            print("[Session ended]")
            break

        if user_input.lower() == "/clear":
            history.clear()
            print("[History cleared]")
            continue

        if user_input.lower() == "/history":
            for turn in history:
                print(f"  [{turn['role']}]: {turn['content'][:100]}")
            continue

        try:
            response = generate_response(
                model_path=args.model_path,
                prompt=user_input,
                system_prompt=args.system_prompt,
                max_new_tokens=args.max_new_tokens,
                temperature=args.temperature,
                top_p=args.top_p,
                top_k=args.top_k,
                repetition_penalty=args.repetition_penalty,
                loader=loader,
                history=history,
                use_chat_template=args.use_chat_template,
            )
            print(f"\n[AI]: {response}")
            history.append({"role": "user", "content": user_input})
            history.append({"role": "assistant", "content": response})
        except Exception as e:
            print(f"\n[Error]: {e}", file=sys.stderr)


def single_shot(args: argparse.Namespace) -> None:
    """Run a single prompt and print the response."""
    loader = ModelLoader(args.model_path, quantization=args.quantization)
    response = generate_response(
        model_path=args.model_path,
        prompt=args.prompt,
        system_prompt=args.system_prompt,
        max_new_tokens=args.max_new_tokens,
        temperature=args.temperature,
        top_p=args.top_p,
        top_k=args.top_k,
        repetition_penalty=args.repetition_penalty,
        loader=loader,
        use_chat_template=args.use_chat_template,
    )
    print(response)


def parse_args() -> argparse.Namespace:
    """Parse command-line arguments."""
    parser = argparse.ArgumentParser(
        description="Local LLM inference engine using HuggingFace Transformers."
    )
    parser.add_argument(
        "--model",
        dest="model_path",
        type=str,
        default="meta-llama/Meta-Llama-3-8B-Instruct",
        help="HuggingFace model path or local model directory",
    )
    parser.add_argument(
        "--quantization",
        type=str,
        choices=["4bit", "8bit", None],
        default=None,
        help="Optional quantization mode (4bit or 8bit)",
    )
    parser.add_argument(
        "--prompt",
        type=str,
        default=None,
        help="Single prompt to run (omit for interactive mode)",
    )
    parser.add_argument(
        "--system-prompt",
        type=str,
        default="You are a helpful AI assistant. Provide clear, accurate, and detailed responses.",
        help="System prompt to guide model behavior",
    )
    parser.add_argument(
        "--max-new-tokens",
        type=int,
        default=2048,
        help="Maximum number of new tokens to generate (default: 2048)",
    )
    parser.add_argument(
        "--temperature",
        type=float,
        default=0.7,
        help="Sampling temperature (default: 0.7)",
    )
    parser.add_argument(
        "--top-p",
        type=float,
        default=0.95,
        help="Top-p nucleus sampling (default: 0.95)",
    )
    parser.add_argument(
        "--top-k",
        type=int,
        default=50,
        help="Top-k sampling (default: 50)",
    )
    parser.add_argument(
        "--repetition-penalty",
        type=float,
        default=1.1,
        help="Repetition penalty (default: 1.1)",
    )
    parser.add_argument(
        "--use-chat-template",
        action="store_true",
        default=True,
        help="Use the model's chat template for conversation (default: True)",
    )
    parser.add_argument(
        "--no-chat-template",
        dest="use_chat_template",
        action="store_false",
        help="Disable chat template, use raw prompt",
    )

    return parser.parse_args()


if __name__ == "__main__":
    args = parse_args()

    if args.prompt:
        single_shot(args)
    else:
        interactive_loop(args)
