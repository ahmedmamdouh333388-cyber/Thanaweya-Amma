# model_loader.py
# Handles model weight loading, device placement, and quantization options.

from typing import Tuple

import torch
from transformers import AutoModelForCausalLM, AutoTokenizer


class ModelLoader:
    """Loads and configures a local LLM from HuggingFace or a local directory."""

    def __init__(self, model_path: str, quantization: str | None = None):
        """
        Initialize the model loader.

        Args:
            model_path: HuggingFace model identifier or local path to model weights.
            quantization: Optional quantization method ("4bit", "8bit", or None).
        """
        self.model_path = model_path
        self.quantization = quantization
        self._model: AutoModelForCausalLM | None = None
        self._tokenizer: AutoTokenizer | None = None

    def load(self) -> Tuple[AutoModelForCausalLM, AutoTokenizer]:
        """
        Load model weights and tokenizer.

        Returns:
            Tuple of (model, tokenizer) ready for inference.
        """
        if self._model is not None and self._tokenizer is not None:
            return self._model, self._tokenizer

        print(f"[ModelLoader] Loading tokenizer from: {self.model_path}")
        self._tokenizer = AutoTokenizer.from_pretrained(
            self.model_path,
            trust_remote_code=True,
            padding_side="left",
        )

        if self._tokenizer.pad_token is None:
            self._tokenizer.pad_token = self._tokenizer.eos_token

        print(f"[ModelLoader] Loading model weights from: {self.model_path}")
        model_kwargs = self._build_model_kwargs()
        self._model = AutoModelForCausalLM.from_pretrained(
            self.model_path,
            trust_remote_code=True,
            **model_kwargs,
        )

        # Avoid calling .to(device) when device_map="auto" or quantization is active
        if "device_map" not in model_kwargs and self.quantization is None:
            device = "cuda" if torch.cuda.is_available() else "cpu"
            self._model = self._model.to(device)

        actual_device = next(self._model.parameters()).device
        print(f"[ModelLoader] Model loaded on device: {actual_device}")
        print(f"[ModelLoader] Parameters: {self._model.num_parameters() / 1e9:.2f}B")

        return self._model, self._tokenizer

    def _build_model_kwargs(self) -> dict:
        """Build keyword arguments for model loading based on quantization setting."""
        kwargs: dict = {}

        if self.quantization == "4bit":
            from transformers import BitsAndBytesConfig

            kwargs["quantization_config"] = BitsAndBytesConfig(
                load_in_4bit=True,
                bnb_4bit_compute_dtype=torch.float16,
                bnb_4bit_use_double_quant=True,
                bnb_4bit_quant_type="nf4",
            )
            kwargs["device_map"] = "auto"
        elif self.quantization == "8bit":
            from transformers import BitsAndBytesConfig

            kwargs["quantization_config"] = BitsAndBytesConfig(
                load_in_8bit=True,
            )
            kwargs["device_map"] = "auto"
        else:
            kwargs["torch_dtype"] = (
                torch.float16 if torch.cuda.is_available() else torch.float32
            )
            kwargs["device_map"] = "auto"

        return kwargs

    def unload(self) -> None:
        """Free model from memory."""
        if self._model is not None:
            del self._model
            self._model = None
        if self._tokenizer is not None:
            del self._tokenizer
            self._tokenizer = None
        if torch.cuda.is_available():
            torch.cuda.empty_cache()

    @property
    def is_loaded(self) -> bool:
        """Check if model is currently loaded in memory."""
        return self._model is not None and self._tokenizer is not None

    @property
    def model_info(self) -> dict:
        """Return metadata about the loaded model."""
        if self._model is None:
            return {"status": "not_loaded"}
        return {
            "status": "loaded",
            "model_path": self.model_path,
            "num_parameters": self._model.num_parameters(),
            "quantization": self.quantization,
            "device": str(next(self._model.parameters()).device),
            "vocab_size": self._tokenizer.vocab_size if self._tokenizer else None,
        }
