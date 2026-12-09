// 文件列表右键菜单：点在哪儿给哪儿的操作，别再把目录操作和单项操作堆成一长串
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { fileContextMenuLayout } from "../src/utils/fileContextMenu.js";

const flat = (layout) => layout.flat();
const folder = { isDirectory: true };
const file = { isDirectory: false };

describe("fileContextMenuLayout", () => {
  it("空白处只给当前目录的操作", () => {
    const layout = fileContextMenuLayout({ entry: null, count: 3 });
    assert.deepEqual(layout, [["uploadFiles", "uploadFolder", "paste"], ["newFolder", "newFile"], ["refresh"]]);
  });

  it("点在某一项上不再出现目录操作", () => {
    for (const entry of [folder, file]) {
      const actions = flat(fileContextMenuLayout({ entry, count: 1 }));
      for (const directoryAction of ["uploadFiles", "uploadFolder", "paste", "newFolder", "newFile", "refresh"]) {
        assert.ok(!actions.includes(directoryAction), directoryAction);
      }
    }
  });

  it("目录能打开、能 cd，文件能编辑", () => {
    assert.deepEqual(fileContextMenuLayout({ entry: folder, count: 1 })[0], ["open", "cdTerminal", "download"]);
    assert.deepEqual(fileContextMenuLayout({ entry: file, count: 1 })[0], ["edit", "download"]);
  });

  it("压缩包把解压放在最前面一组", () => {
    assert.deepEqual(fileContextMenuLayout({ entry: file, count: 1, archive: "archive" })[0], ["edit", "extractToFolder", "extractHere", "download"]);
    assert.deepEqual(fileContextMenuLayout({ entry: file, count: 1, archive: "gzip" })[0], ["edit", "extractGzip", "download"]);
  });

  it("多选时只留能一起做的，删除单独一组", () => {
    assert.deepEqual(fileContextMenuLayout({ entry: file, count: 4, archive: "archive" }), [["download", "compress"], ["delete"]]);
  });

  it("删除永远单独在最后一组", () => {
    for (const context of [{ entry: folder, count: 1 }, { entry: file, count: 1 }, { entry: file, count: 2 }]) {
      const layout = fileContextMenuLayout(context);
      assert.deepEqual(layout.at(-1), ["delete"]);
      assert.equal(flat(layout).filter((action) => action === "delete").length, 1);
    }
  });

  it("每次返回新数组，组件改了也不污染下一次", () => {
    fileContextMenuLayout({ entry: null, count: 0 })[0].push("x");
    assert.deepEqual(fileContextMenuLayout({ entry: null, count: 0 })[0], ["uploadFiles", "uploadFolder", "paste"]);
  });
});
