import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (path) =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const [tool] = read("../extension.json").provides.links;
const kind = (name) => tool.kinds.find((k) => k.takesOver === name);

/** at is what a place such as $.labels[*].name holds in an answer. */
const at = (answer, path) =>
  path
    .split(".")
    .slice(1)
    .reduce(
      (values, step) => {
        const [name, all] = step.split("[*]");
        const next = values.map((v) => v?.[name]);
        return all === undefined ? next : next.flat();
      },
      [answer],
    )
    .flat()
    .join(", ");

function match(href) {
  for (const k of tool.kinds)
    for (const pattern of k.links) {
      const re = pattern
        .replace(/[.?]/g, "\\$&")
        .replace(/\{(\w+)(\+?)\}/g, (_, name, rest) =>
          rest ? `(?<${name}>.+?)` : `(?<${name}>[^/]+)`,
        );
      const found = new RegExp(`^${re}$`).exec(href.split(/[?#]/)[0]);
      if (found) return { ...found.groups, kind: k.takesOver };
    }
}

test("the links people paste are read, and no other", () => {
  const got = match("https://www.dropbox.com/scl/fi/abc/Plan.pdf");
  assert.equal(got?.kind, "dropbox.file");
  for (const [name, value] of Object.entries({ id: "abc" }))
    assert.equal(got[name], value);
  assert.equal(match("https://www.dropbox.com/home"), undefined);
});

test("the answer of Dropbox fills the card", () => {
  const { read: call, fields } = kind("dropbox.file");
  const answer = read("answers/file.json");
  assert.equal(at(answer, call.map.id), "id:7");
  assert.equal(at(answer, call.map.title), "Plan.pdf");
  assert.deepEqual(
    fields.map((f) => at(answer, f.path)),
    ["48210"],
  );
});

test("it uses the sign-in people already gave, asks nothing more and only reads", () => {
  assert.equal(tool.takesOver, "dropbox_files");
  assert.equal(tool.access, undefined);
  assert.equal(tool.hosts, undefined);
  for (const k of tool.kinds) {
    assert.equal(k.actions, undefined);
    for (const call of [k.read, k.search])
      assert.equal(call.body !== undefined, call.reads === true);
  }
});
