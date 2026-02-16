import os
import io
import base64
from sarvamai import SarvamAI
import requests
from dotenv import load_dotenv

load_dotenv()

SARVAM_API_KEY = os.environ.get("SARVAM_API_KEY")

client = SarvamAI(api_subscription_key=SARVAM_API_KEY)


def transcribe_audio(file_bytes, filename):
    try:
        response = client.speech_to_text.translate(
            file=("audio.mp4", file_bytes, 'audio/mp4'),
            model='saaras:v3',
        )
        #print(response)
        return response.transcript , response.language_code
    except Exception as e:
        print(f"Sarvam Error: {e}")
        return None

def text_to_speech(text_to_speak: str):
    url = "https://api.sarvam.ai/text-to-speech"

    payload = {
        "inputs": [text_to_speak],
        "target_language_code": "hi-IN",  # 'hi-IN' gives a nice Indian accent even for English text
        "speaker": "anushka",  # Standard female voice
        "pace": 1.0,  # 1.0 is normal speed
        "speech_sample_rate": 8000,
        "enable_preprocessing": True,
        "model": "bulbul:v2"
    }

    headers = {
        'api-subscription-key': SARVAM_API_KEY,
        'Content-Type': 'application/json'
    }

    try:
        response = requests.post(url, json=payload, headers=headers)
        response.raise_for_status()

        # Sarvam returns a list of base64 strings in "audios"
        data = response.json()
        if "audios" in data and len(data["audios"]) > 0:
            return data["audios"][0]  # Return the Base64 string directly

        return None

    except Exception as e:
        print(f"Sarvam TTS Error: {e}")
        return None