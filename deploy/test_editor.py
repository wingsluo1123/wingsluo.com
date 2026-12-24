"""Run with python deploy/test_editor.py. Never contacts a remote repository."""
import base64
import hashlib
import io
import json
import os
from pathlib import Path
import runpy
import tempfile
import threading
import time
import unittest
from unittest.mock import patch
from urllib.error import HTTPError


class EditorTests(unittest.TestCase):
    def setUp(self):
        with tempfile.TemporaryDirectory() as temp:
            config = Path(temp) / "test.json"
            config.write_text(json.dumps(dict(session_secret="00", password_hash="00", salt="00")))
            with patch.dict(os.environ, BLOG_ACCESS_CONFIG=str(config)):
                app = runpy.run_path(str(Path(__file__).with_name("access-server.py")))
        self.publish = app["publish"]
        self.write = app["write_article"]
        self.delete = app["delete_article"]
        self.update_header = app["update_header"]
        workspace = tempfile.TemporaryDirectory()
        self.addCleanup(workspace.cleanup)
        token = Path(workspace.name) / 'test-token'
        token.write_text('test')
        self.post = dict(id="post-1234567890abcdef", title='测试 "标题"', tags='中文，Test,中文',
                         description="摘要\n---\ndraft: true", body="正文", version=None)
        self.source = dict(header="---\ntitle: Test\n---\n", path="src/content/posts/test.md")
        self.image = base64.b64encode(base64.b64decode(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
        )).decode()
        self.name = hashlib.sha256(self.image.encode()).hexdigest() + ".png"
        self.body = "New ![](/images/test/" + self.name + ")"
        self.images = {self.name: self.image}
        self.calls = []
        self.raw = self.source["header"] + "Old"
        self.sha = "sha-old"
        self.deleted = False
        mock = patch.dict(self.publish.__globals__, urlopen=self.request,
                          TOKEN_FILE=token, DRAFTS=Path(workspace.name) / "drafts.db")
        mock.start()
        self.addCleanup(mock.stop)

    def request(self, request, timeout):
        method = request.get_method()
        url = request.full_url.split("/wingsluo.com/")[1]
        payload = json.loads(request.data or "null")
        self.calls.append((method, url, payload))
        if url.startswith('contents/src/content/posts/post-'):
            if method == "GET":
                raise HTTPError(url, 404, 'Not found', {}, None)
            return io.BytesIO(b'{}')
        if url.startswith('contents/src/content/posts/test.md'):
            if method == "GET":
                if self.raw is None:
                    raise HTTPError(url, 404, 'Not found', {}, None)
                data = {"content": base64.b64encode(self.raw.encode()).decode(), "sha": self.sha}
                return io.BytesIO(json.dumps(data).encode())
            if method == "PUT":
                self.raw = base64.b64decode(payload["content"]).decode()
                self.sha = "sha-" + str(len(self.calls))
                return io.BytesIO(b'{}')
            if method == "DELETE":
                if payload.get("sha") != self.sha:
                    raise HTTPError(url, 409, 'Conflict', {}, None)
                self.raw = None
                self.deleted = True
                return io.BytesIO(b'{}')
        responses = {
            "git/ref/heads/feat/astropaper-blog": {"object": {"sha": "base"}},
            "git/commits/base": {"tree": {"sha": "original"}},
            "git/blobs": {"sha": "image"},
            "git/trees": {"sha": "updated"},
            "git/commits": {"sha": "commit"},
            "git/refs/heads/feat/astropaper-blog": {},
        }
        if url == "git/trees":
            for entry in payload.get("tree", []):
                if entry.get("path") == self.source["path"] and "content" in entry:
                    self.raw = entry["content"]
                    self.sha = "sha-" + str(len(self.calls))
        return io.BytesIO(json.dumps(responses[url]).encode())

    def test_publish(self):
        self.assertEqual(self.publish(self.source, "Old", self.body, "test", self.images), 204)
        tree = self.calls[-3][2]
        self.assertEqual(tree["base_tree"], "original")
        self.assertEqual(tree["tree"][0]["content"], self.source["header"] + self.body)
        self.assertEqual(tree["tree"][1]["path"], "public/images/test/" + self.name)
        self.assertEqual(self.calls[-2][2]["parents"], ["base"])
        self.assertEqual(self.calls[-1], ("PATCH", "git/refs/heads/feat/astropaper-blog",
                                          {"sha": "commit", "force": False}))

    def test_conflict(self):
        self.assertEqual(self.publish(self.source, "Stale", self.body, "test", self.images), 409)
        self.assertTrue(all(method == "GET" for method, _, _ in self.calls))

    def test_reject_invalid_images(self):
        for images in [{"../file.png": self.image}, {self.name: "invalid"}]:
            with self.assertRaises(ValueError):
                self.publish(self.source, "Old", self.body, "test", images)
        with self.assertRaises(ValueError):
            self.publish(self.source, "Old", "No image", "test", self.images)
        self.assertFalse(self.calls)

    def test_draft_lifecycle(self):
        post = self.post
        first = self.write(dict(post, action='draft'))
        self.assertEqual(self.write(dict(post, action='draft')), 409)
        self.assertEqual(self.write(dict(post, action='create')), 409)
        self.assertEqual(self.write(dict(post, action='delete')), 409)
        self.assertEqual(self.write(dict(action='list'))['drafts'][0]['title'], post['title'])
        self.assertEqual(self.write(dict(post, action='load'))['body'], post['body'])
        self.assertFalse(self.calls)
        post.update(first)
        self.assertEqual(self.write(dict(post, action='create')), 204)
        method, url, payload = self.calls[0]
        self.assertEqual(method, 'PUT')
        self.assertNotIn('sha', payload)
        content = base64.b64decode(payload['content']).decode()
        self.assertIn('tags: ["中文", "Test"]', content)
        self.assertIn('pubDatetime: ', content)
        self.assertTrue(content.endswith('draft: false\n---\n\n正文'))
        self.assertEqual(self.write(dict(action='list')), {'drafts': []})

    def test_draft_with_image(self):
        post = self.post
        post.update(images=self.images, body=self.body.replace('/test/', '/' + post['id'] + '/'))
        post.update(self.write(dict(post, action='draft')))
        self.assertEqual(self.write(dict(post, action='load'))['images'], post['images'])
        self.assertEqual(self.write(dict(post, action='create')), 204)
        self.assertEqual(self.calls[-3][2]['tree'][1]['path'], 'public/images/'+post['id']+'/'+self.name)

    def test_retain_draft_after_failure(self):
        post = self.post
        post.update(self.write(dict(post, action='draft')))
        with patch.dict(self.write.__globals__, publish=lambda *args: 409):
            self.assertEqual(self.write(dict(post, action='create')), 409)
        self.assertEqual(self.write(dict(post, action='load'))['version'], post['version'])
        self.assertEqual(self.write(dict(post, action='delete')), 204)
        self.assertEqual(self.write(dict(post, action='load')), 404)
        self.assertEqual(self.write(dict(post, id='../test', action='create')), 400)

    def rich_header(self):
        return (
            '---\n'
            'title: "Test: A # title"\n'
            '# keep this comment\n'
            'description: >-\n'
            '  old long\n'
            '  description\n'
            'tags:\n'
            '  - old\n'
            '  - "two words"\n'
            'featured: true\n'
            'modDatetime: 2026-11-24T12:00:00+08:00\n'
            'typora-copy-images-to: ../../../public/images/test\n'
            '---\n'
        )

    def test_update_header_preserves_other_fields(self):
        header = self.rich_header()
        updated = self.update_header(
            header, description='新简介\n第二行', tags=['学习', 'AI', '学习'])
        self.assertEqual(
            updated,
            '---\n'
            'title: "Test: A # title"\n'
            '# keep this comment\n'
            'description: "新简介\\n第二行"\n'
            'tags: ["学习", "AI"]\n'
            'featured: true\n'
            'modDatetime: 2026-11-24T12:00:00+08:00\n'
            'typora-copy-images-to: ../../../public/images/test\n'
            '---\n')
        renamed = self.update_header(header, title='新标题：计网 "复习" #1')
        self.assertIn('title: "新标题：计网 \\"复习\\" #1"\n', renamed)
        self.assertIn('description: >-\n  old long\n  description\n', renamed)
        self.assertIn('tags:\n  - old\n  - "two words"\n', renamed)
        # Only the changed field is rewritten.
        only_tags = self.update_header(header, tags='a, b，a')
        self.assertIn('description: >-\n  old long\n  description\n', only_tags)
        self.assertIn('tags: ["a", "b"]\n', only_tags)
        self.assertEqual(self.update_header(header), header)
        self.assertEqual(
            self.update_header('---\ntitle: T\n---\n', description='', tags=[]),
            '---\ntitle: T\ndescription: ""\ntags: []\n---\n')
        for kwargs in [dict(tags='x' * 41), dict(tags=['t' + str(i) for i in range(16)]),
                       dict(tags=['a/b']), dict(tags=['—']), dict(tags=5),
                       dict(description='x' * 501), dict(description=5),
                       dict(title=''), dict(title='   '), dict(title='x' * 161),
                       dict(title='第一行\n第二行'), dict(title='bad\x00title'), dict(title=5)]:
            with self.assertRaises(ValueError):
                self.update_header(header, **kwargs)

    def test_publish_metadata_rewrites_only_requested_fields(self):
        header = self.rich_header()
        self.source["header"] = header
        self.raw = header + "Old"
        self.assertEqual(self.publish(self.source, "Old", "新正文", "test", {},
                                      title="新计网标题", description="新简介", tags="学习, AI, 学习"), 204)
        expected = self.update_header(header, title="新计网标题", description="新简介", tags=["学习", "AI"])
        self.assertEqual(self.raw, expected + "新正文")
        self.assertEqual(self.calls[-1][0], "PUT")
        self.assertEqual(self.calls[-1][2]["branch"], "feat/astropaper-blog")
        # The returned header is the exact content now stored in the repository.
        self.assertEqual(self.source["header"], expected)
        self.assertEqual(self.publish(self.source, "新正文", "再改正文", "test", {},
                                      expected_header=expected, tags=["复习"]), 204)
        only_tags = self.update_header(expected, tags=["复习"])
        self.assertEqual(self.raw, only_tags + "再改正文")
        self.assertIn('title: "新计网标题"\n', self.raw)
        self.assertIn('description: "新简介"\n', self.raw)
        self.assertEqual(self.source["header"], only_tags)

    def test_body_only_edit_keeps_header_exactly(self):
        header = '---\ntitle: T\ndescription:    old spaced\ntags: [ a , b ]\n---\n'
        self.source["header"] = header
        self.raw = header + "Body"
        self.assertEqual(self.publish(self.source, "Body", "Next", "test", {},
                                      expected_header=header), 204)
        self.assertEqual(self.raw, header + "Next")
        self.assertEqual(self.source["header"], header)

    def test_publish_rejects_stale_metadata(self):
        header = '---\ntitle: T\ndescription: "original"\ntags: ["a"]\n---\n'
        self.source["header"] = header
        self.raw = self.update_header(header, description="远端简介") + "Old"
        before = self.raw
        self.assertEqual(self.publish(self.source, "Old", "New", "test", {},
                                      expected_header=header, description="本地简介"), 409)
        self.assertEqual(self.raw, before)
        self.assertTrue(all(method == "GET" for method, _, _ in self.calls))

    def test_delete_article_success_conflict_and_idempotence(self):
        header = '---\ntitle: T\ndescription: "original"\ntags: ["a"]\n---\n'
        self.source["header"] = header
        self.sha = "sha-current"
        self.raw = header + "Changed"
        self.assertEqual(self.delete(self.source, "Old", header, "test"), 409)
        self.assertFalse(self.deleted)
        self.raw = header + "Old"
        self.assertEqual(self.delete(self.source, "Old", header, "test"), 204)
        self.assertTrue(self.deleted)
        self.assertIsNone(self.raw)
        method, url, payload = self.calls[-1]
        self.assertEqual((method, url), ("DELETE", "contents/src/content/posts/test.md"))
        self.assertEqual(payload, {"message": "Delete src/content/posts/test.md",
                                   "sha": "sha-current", "branch": "feat/astropaper-blog"})
        # Retrying after the file is already gone is a successful no-op.
        self.assertEqual(self.delete(self.source, "Old", header, "test"), 204)
        self.assertEqual(self.calls[-1][0], "GET")

    def test_images_have_no_count_limit_in_drafts_or_publish_but_keep_a_budget(self):
        images = {}
        refs = []
        original = base64.b64decode(self.image)
        for index in range(9):
            encoded = base64.b64encode(original + bytes([index])).decode()
            name = hashlib.sha256(encoded.encode()).hexdigest() + ".png"
            images[name] = encoded
            refs.append("![](/images/test/" + name + ")")
        body = "\n\n".join(refs)
        # New-article drafts can also hold more than the former eight images.
        post = dict(self.post, images=images,
                    body=body.replace('/images/test/', '/images/' + self.post['id'] + '/'))
        post.update(self.write(dict(post, action='draft')))
        self.assertEqual(len(self.write(dict(post, action='load'))['images']), 9)
        self.assertEqual(self.write(dict(post, action='delete')), 204)
        self.assertFalse(self.calls)
        # Publishing (new or existing articles) accepts more than the old eight.
        self.assertEqual(self.publish(self.source, "Old", body, "test", images), 204)
        tree = [payload for method, url, payload in self.calls
                if method == "POST" and url == "git/trees"][0]
        self.assertEqual(len(tree["tree"]), 1 + 9)
        self.assertTrue(all("sha" in entry for entry in tree["tree"][1:]))
        self.assertEqual(sum(method == "POST" and url == "git/blobs"
                             for method, url, _ in self.calls), 9)
        with patch.dict(self.publish.__globals__, EDIT_IMAGE_BUDGET=100):
            with self.assertRaises(OverflowError):
                self.publish(self.source, self.raw[len(self.source["header"]):], body,
                             "test", images)

    def test_image_blob_uploads_run_concurrently(self):
        images = {}
        refs = []
        original = base64.b64decode(self.image)
        for index in range(9):
            encoded = base64.b64encode(original + bytes([index])).decode()
            name = hashlib.sha256(encoded.encode()).hexdigest() + ".png"
            images[name] = encoded
            refs.append("![](/images/test/" + name + ")")
        body = "\n\n".join(refs)
        request = self.request
        guard = threading.Lock()
        active = 0
        peak = 0

        def delayed(req, timeout):
            nonlocal active, peak
            if req.full_url.endswith("/git/blobs"):
                with guard:
                    active += 1
                    peak = max(peak, active)
                try:
                    time.sleep(0.08)
                    return request(req, timeout)
                finally:
                    with guard:
                        active -= 1
            return request(req, timeout)

        with patch.dict(self.publish.__globals__, urlopen=delayed):
            self.assertEqual(self.publish(self.source, "Old", body, "test", images), 204)
        self.assertGreaterEqual(peak, 2, "blob uploads overlap")
        self.assertLessEqual(peak, 5, "parallelism stays bounded")
        tree = [payload for method, url, payload in self.calls
                if method == "POST" and url == "git/trees"][0]
        self.assertEqual([entry["path"] for entry in tree["tree"][1:]],
                         ["public/images/test/" + name for name in images])


if __name__ == "__main__":
    unittest.main()
