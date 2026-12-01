#!/usr/bin/python3
"""Run as root to set the blog password and invalidate existing sessions."""

import getpass
import hashlib
import json
import os
from pathlib import Path
import secrets
import subprocess
import sys
import tempfile


if __name__ == '__main__':
    if os.geteuid() != 0:
        sys.exit('Run with sudo.')
    password = sys.stdin.readline().rstrip('\r\n') if '--stdin' in sys.argv else getpass.getpass('New blog password: ')
    if not password or len(password) > 256:
        sys.exit('Password must contain 1 to 256 characters.')
    if '--stdin' not in sys.argv and password != getpass.getpass('Repeat password: '):
        sys.exit('Passwords do not match.')
    salt = secrets.token_bytes(32)
    config = {
        'salt': salt.hex(),
        'password_hash': hashlib.pbkdf2_hmac('sha256', password.encode(), salt, 600000).hex(),
        'session_secret': secrets.token_hex(32),
    }
    directory = Path('/etc/wingsluo-access')
    directory.mkdir(mode=0o750, exist_ok=True)
    import grp
    group = grp.getgrnam('blogaccess').gr_gid
    os.chown(directory, 0, group)
    directory.chmod(0o750)
    descriptor, temporary = tempfile.mkstemp(dir=directory)
    try:
        with os.fdopen(descriptor, 'w') as output:
            json.dump(config, output)
            output.write('\n')
        os.chown(temporary, 0, group)
        os.chmod(temporary, 0o640)
        os.replace(temporary, directory / 'credentials.json')
    finally:
        Path(temporary).unlink(missing_ok=True)
    subprocess.run(['systemctl', 'restart', 'wingsluo-access'], check=True)
    print('Blog password updated. Previous sessions have expired.')
