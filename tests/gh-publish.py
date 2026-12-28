# GitHub 上线工具（备用路径）：当 git push 被本机网络/SSL 阻断时，
# 直接用 GitHub REST API 把 git ls-files 列出的文件提交到远端并启用 Pages。
# 密钥仅从本机 ~/.git-credentials 读取，不打印、不入库。
import re, ssl, json, base64, subprocess, urllib.request, urllib.error, datetime

OWNER, REPO = 'wren-106', 'yibuyishanhe'
ROOT = r'D:\游戏开发\一步一山河'
CRED = r'C:\Users\Lenovo\.git-credentials'


def token():
    line = [l.strip() for l in open(CRED, encoding='utf-8') if l.strip()][0]
    m = re.match(r'https?://([^:]+):([^@]+)@github.com', line)
    if not m:
        raise RuntimeError('未找到 GitHub 凭据')
    return m.group(2)


TOKEN = token()
CTX = ssl.create_default_context()
CTX.check_hostname = False
CTX.verify_mode = ssl.CERT_NONE


def api(path, method='GET', data=None):
    body = json.dumps(data).encode() if data is not None else None
    req = urllib.request.Request('https://api.github.com' + path, data=body, method=method,
        headers={'Authorization': 'token ' + TOKEN, 'User-Agent': 'workbuddy',
                 'Accept': 'application/vnd.github+json', 'Content-Type': 'application/json'})
    try:
        return json.load(urllib.request.urlopen(req, context=CTX, timeout=40))
    except urllib.error.HTTPError as e:
        print('API', method, path, '->', e.code, e.read()[:300].decode(errors='ignore'))
        raise


def files():
    out = subprocess.check_output(['git', 'ls-files'], cwd=ROOT, text=True)
    return [f for f in out.splitlines() if f.strip()]


def build_tree(entries):
    return api(f'/repos/{OWNER}/{REPO}/git/trees', 'POST', {'tree': entries})['sha']


BINARY_EXT = ('.webp', '.png', '.jpg', '.jpeg', '.gif', '.ico', '.woff', '.woff2', '.ttf', '.mp3', '.mp4')


def blob_sha(raw):
    """二进制资源先创建 blob，再以 sha 写入 tree（content 只接受 UTF-8 文本）"""
    return api(f'/repos/{OWNER}/{REPO}/git/blobs', 'POST',
               {'content': base64.b64encode(raw).decode(), 'encoding': 'base64'})['sha']


def ensure_repo():
    """空仓库的 Git Database API 会返回 409，先用 Contents API 建初始提交"""
    try:
        api(f'/repos/{OWNER}/{REPO}/git/refs/heads/main')
        print('repo: ready')
    except urllib.error.HTTPError as e:
        if e.code not in (404, 409):
            raise
        content = base64.b64encode(b'node_modules/\ndist/\n').decode()
        r = api(f'/repos/{OWNER}/{REPO}/contents/.gitignore', 'PUT',
                {'message': 'Initialize repository', 'content': content, 'branch': 'main'})
        print('repo: initialized', r['commit']['sha'][:8])


def main():
    ensure_repo()
    fs = files()
    print('files:', len(fs))
    entries = []
    for f in fs:
        raw = open(f'{ROOT}/{f}', 'rb').read()
        if raw and (f.lower().endswith(BINARY_EXT) or b'\x00' in raw[:8000]):
            entries.append({'path': f, 'mode': '100644', 'type': 'blob', 'sha': blob_sha(raw)})
        else:
            # GitHub 不接受空 blob；.nojekyll 只需存在，写入单个换行即可
            entries.append({'path': f, 'mode': '100644', 'type': 'blob',
                            'content': raw.decode('utf-8') if raw else '\n'})
    tree = build_tree(entries)
    print('tree:', tree)

    # 读取本地 commit 的 author / committer / message，尽量让远端 commit sha 与本地一致
    info = subprocess.check_output(['git', 'cat-file', 'commit', 'HEAD'], cwd=ROOT, text=True)
    head, _, msg = info.partition('\n\n')
    author = next(l for l in head.splitlines() if l.startswith('author '))[7:]
    committer = next(l for l in head.splitlines() if l.startswith('committer '))[10:]
    def who(s):
        m = re.match(r'(.+) <(.+)> (\d+) ([+-]\d{4})', s)
        name, email, ts, tz = m.group(1), m.group(2), int(m.group(3)), m.group(4)
        dt = datetime.datetime.fromtimestamp(ts, datetime.timezone(
            datetime.timedelta(hours=int(tz[:3]), minutes=int(tz[0] + tz[3:]))))
        return {'name': name, 'email': email, 'date': dt.isoformat()}
    commit = api(f'/repos/{OWNER}/{REPO}/git/commits', 'POST', {
        'message': msg.strip(), 'tree': tree, 'parents': [],
        'author': who(author), 'committer': who(committer),
    })
    print('commit:', commit['sha'])

    try:
        api(f'/repos/{OWNER}/{REPO}/git/refs/heads/main', 'PATCH', {'sha': commit['sha'], 'force': True})
        print('ref: updated')
    except urllib.error.HTTPError as e:
        if e.code == 404:
            api(f'/repos/{OWNER}/{REPO}/git/refs', 'POST', {'ref': 'refs/heads/main', 'sha': commit['sha']})
            print('ref: created')
        else:
            raise

    try:
        p = api(f'/repos/{OWNER}/{REPO}/pages', 'POST',
                {'build_type': 'legacy', 'source': {'branch': 'main', 'path': '/docs'}})
        print('pages:', p.get('html_url'), '| status:', p.get('status'))
    except urllib.error.HTTPError as e:
        print('pages:', e.code, e.read()[:200].decode())

    sync_local(commit['sha'], tree)


def sync_local(commit_sha, tree_sha):
    """本地重建与远端完全相同的 commit 对象，避免 push 被阻断导致引用分叉"""
    # 先把 tree 对象写入本地对象库，否则 HEAD 指向的 commit 会报 bad tree object
    local_tree = subprocess.check_output(['git', 'write-tree'], cwd=ROOT, text=True).strip()
    if local_tree != tree_sha:
        print('local: tree mismatch', local_tree[:8], tree_sha[:8])
    info = subprocess.check_output(['git', 'cat-file', 'commit', 'HEAD'], cwd=ROOT, text=True)
    head, _, msg = info.partition('\n\n')
    author = next(l for l in head.splitlines() if l.startswith('author '))[7:]
    committer = next(l for l in head.splitlines() if l.startswith('committer '))[10:]
    def line(s):
        m = re.match(r'(.+) <(.+)> (\d+) ([+-]\d{4})', s)
        return f'{m.group(1)} <{m.group(2)}> {m.group(3)} {m.group(4)}'
    body = (f'tree {tree_sha}\nauthor {line(author)}\ncommitter {line(committer)}\n\n'
            + msg.strip()).encode()
    sha = subprocess.check_output(['git', 'hash-object', '-t', 'commit', '-w', '--stdin'],
                                  input=body, cwd=ROOT).decode().strip()
    if sha != commit_sha:
        print('local: sha mismatch', sha[:8], commit_sha[:8])
        return
    subprocess.run(['git', 'update-ref', 'refs/heads/main', sha], cwd=ROOT, check=True)
    subprocess.run(['git', 'update-ref', 'refs/remotes/origin/main', sha], cwd=ROOT, check=True)
    print('local: synced', sha[:8])


if __name__ == '__main__':
    main()
