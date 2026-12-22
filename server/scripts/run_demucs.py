import argparse
import json
import shutil
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np
import torch
from demucs.apply import apply_model
from demucs.pretrained import get_model


def decode_audio_with_ffmpeg(input_path: str, samplerate: int, channels: int) -> torch.Tensor:
    ffmpeg_binary = shutil.which("ffmpeg")
    if not ffmpeg_binary:
        raise RuntimeError("ffmpeg is not available in PATH for Demucs decoding.")

    command = [
        ffmpeg_binary,
        "-v",
        "error",
        "-i",
        input_path,
        "-map",
        "0:a:0",
        "-ac",
        str(channels),
        "-ar",
        str(samplerate),
        "-f",
        "f32le",
        "-",
    ]

    completed = subprocess.run(command, check=True, capture_output=True)
    audio = np.frombuffer(completed.stdout, dtype=np.float32)

    if audio.size == 0:
        raise RuntimeError("Decoded audio is empty.")

    trimmed_size = audio.size - (audio.size % channels)
    if trimmed_size <= 0:
        raise RuntimeError("Decoded audio does not contain a full frame.")

    audio = audio[:trimmed_size].reshape(-1, channels).T
    return torch.from_numpy(audio.copy())


def save_wave_audio(audio_tensor: torch.Tensor, output_path: Path, samplerate: int) -> None:
    output_path.parent.mkdir(parents=True, exist_ok=True)
    audio = audio_tensor.detach().cpu().clamp(-1, 1).numpy().T
    pcm = (audio * 32767.0).astype(np.int16)

    with wave.open(str(output_path), "wb") as wav_file:
        wav_file.setnchannels(pcm.shape[1] if pcm.ndim > 1 else 1)
        wav_file.setsampwidth(2)
        wav_file.setframerate(samplerate)
        wav_file.writeframes(pcm.tobytes())


def main() -> int:
    parser = argparse.ArgumentParser(description="Run Demucs and emit stem paths.")
    parser.add_argument("--input", required=True, help="Input audio file")
    parser.add_argument("--output", required=True, help="Temporary output directory")
    parser.add_argument("--model", default="htdemucs", help="Demucs model name")
    args = parser.parse_args()

    output_dir = Path(args.output)
    output_dir.mkdir(parents=True, exist_ok=True)

    try:
        model = get_model(args.model)
        model.cpu()
        model.eval()

        print(f"Loaded Demucs model: {args.model}")
        print(f"Decoding audio with ffmpeg: {args.input}")

        wav = decode_audio_with_ffmpeg(
            args.input,
            samplerate=model.samplerate,
            channels=model.audio_channels,
        )

        print(f"Running Demucs separation at {model.samplerate} Hz...")

        reference = wav.mean(0)
        wav = wav - reference.mean()
        wav = wav / reference.std()

        sources = apply_model(
            model,
            wav[None],
            device="cpu",
            shifts=1,
            split=True,
            overlap=0.25,
            progress=True,
            num_workers=0,
        )[0]

        sources = sources * reference.std()
        sources = sources + reference.mean()

        try:
            vocals_index = list(model.sources).index("vocals")
        except ValueError as error:
            raise RuntimeError("Selected Demucs model does not expose a vocals stem.") from error

        vocals = sources[vocals_index]
        instrumental = torch.zeros_like(vocals)

        for index, source in enumerate(sources):
            if index != vocals_index:
                instrumental += source

        track_dir = output_dir / args.model / Path(args.input).stem
        vocals_path = track_dir / "vocals.wav"
        instrumental_path = track_dir / "no_vocals.wav"

        save_wave_audio(vocals, vocals_path, model.samplerate)
        save_wave_audio(instrumental, instrumental_path, model.samplerate)

        sys.stdout.write(
            json.dumps(
                {
                    "vocalsPath": str(vocals_path),
                    "instrumentalPath": str(instrumental_path),
                },
                ensure_ascii=True,
            )
            + "\n"
        )
        return 0
    except subprocess.CalledProcessError as error:
        stderr = error.stderr.decode("utf-8", errors="ignore") if error.stderr else ""
        stdout = error.stdout.decode("utf-8", errors="ignore") if error.stdout else ""
        if stderr:
            sys.stderr.write(stderr)
        if stdout:
            sys.stderr.write(stdout)
        return error.returncode or 1
    except Exception as error:  # noqa: BLE001
        sys.stderr.write(f"{error}\n")
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
