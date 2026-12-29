# Local LLM Engine

A Python command-line tool for running HuggingFace causal language models locally (supports interactive chat mode, single-shot prompts, and 4-bit/8-bit quantization).

## Project Structure

- `main.py` — CLI entry point and interactive/single-shot inference loop.
- `model_loader.py` — Model and tokenizer loader with optional `bitsandbytes` quantization.
- `requirements.txt` — Python dependencies.

## Installation

```bash
pip install -r requirements.txt
```

## Usage

### Interactive Mode
```bash
python main.py --model meta-llama/Meta-Llama-3-8B-Instruct
```

With 4-bit quantization (recommended for lower VRAM):
```bash
python main.py --model meta-llama/Meta-Llama-3-8B-Instruct --quantization 4bit
```

### Single-Shot Mode
```bash
python main.py --prompt "Explain quantum computing in simple terms."
```

### Interactive Commands
- `/clear` — Clear conversation history
- `/history` — Print current conversation history
- `/quit` or `/exit` or `/q` — Exit the session
