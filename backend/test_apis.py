import os
import httpx
from openai import OpenAI
from dotenv import load_dotenv

load_dotenv()

openai_key = os.getenv("OPENAI_API_KEY")
deepgram_key = os.getenv("DEEPGRAM_API_KEY")

print(f"Testing OpenAI API Key: {openai_key[:8]}...")
try:
    client = OpenAI(api_key=openai_key)
    client.models.list()
    print("✅ OpenAI API key is valid and working.")
except Exception as e:
    print(f"❌ OpenAI API Error: {e}")

print(f"\nTesting Deepgram API Key: {deepgram_key[:8]}...")
try:
    headers = {"Authorization": f"Token {deepgram_key}"}
    response = httpx.get("https://api.deepgram.com/v1/projects", headers=headers, timeout=10.0)
    if response.status_code == 200:
        print("✅ Deepgram API key is valid and working.")
    else:
        print(f"❌ Deepgram API Error: Status {response.status_code} - {response.text}")
except Exception as e:
    print(f"❌ Deepgram API Exception: {e}")
