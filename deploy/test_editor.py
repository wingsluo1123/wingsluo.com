"""Run with python deploy/test_editor.py. Never contacts a remote repository."""
import base64
import hashlib
import io
import json
import os
from pathlib import Path
import runpy
import tempfile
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
        mock = patch.dict(self.publish.__globals__, urlopen=self.request,
                          TOKEN_FILE=token, DRAFTS=Path(workspace.name) / "drafts.db")
        mock.start()
        self.addCleanup(mock.stop)

    def request(self, request, timeout):
        url = request.full_url.split("/wingsluo.com/")[1]
        self.calls.append((request.get_method(), url, json.loads(request.data or "null")))
        if url.startswith('contents/src/content/posts/post-'):
            if request.get_method() == "GET":
                raise HTTPError(url, 404, 'Not found', {}, None)
            return io.BytesIO(b'{}')
        text = (self.source["header"] + "Old").encode()
        responses = {
            "git/ref/heads/feat/astropaper-blog": {"object": {"sha": "base"}},
            "contents/src/content/posts/test.md?ref=base": {"content": base64.b64encode(text).decode()},
            "git/commits/base": {"tree": {"sha": "original"}},
            "git/blobs": {"sha": "image"},
            "git/trees": {"sha": "updated"},
            "git/commits": {"sha": "commit"},
            "git/refs/heads/feat/astropaper-blog": {},
        }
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


if __name__ == "__main__":
    unittest.main()
