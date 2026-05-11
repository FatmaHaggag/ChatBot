import urllib.request
import json
import sys

url = "https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-schnell"
data = json.dumps({"inputs": "test"}).encode("utf-8")
headers = {
    "Content-Type": "application/json"
}
req = urllib.request.Request(url, data=data, headers=headers)
try:
    with urllib.request.urlopen(req) as response:
        print(response.getcode())
        print(response.read().decode('utf-8'))
except urllib.error.HTTPError as e:
    print(e.code)
    try:
        print(e.read().decode('utf-8'))
    except:
        pass
