"""Restore Unix executable modes lost when electron-builder runs on Windows."""
import os
import sys
import tarfile

source, destination = sys.argv[1:3]
executables = {"ssm-ai-coding", "chrome_crashpad_handler"}

with tarfile.open(source, "r:gz") as src, tarfile.open(destination, "w:gz", format=tarfile.PAX_FORMAT) as dst:
    for member in src:
        name = os.path.basename(member.name)
        if name in executables:
            member.mode = 0o755
        elif name == "chrome-sandbox":
            member.mode = 0o4755
        payload = src.extractfile(member) if member.isfile() else None
        dst.addfile(member, payload)
