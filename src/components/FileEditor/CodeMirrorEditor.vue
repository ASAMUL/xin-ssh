<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import {
  EditorView,
  keymap,
  crosshairCursor,
  drawSelection,
  dropCursor,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  highlightWhitespace,
  lineNumbers,
  rectangularSelection,
} from "@codemirror/view";
import { Compartment, EditorState } from "@codemirror/state";
import { defaultKeymap, history, historyKeymap, indentWithTab, redo, selectAll, undo } from "@codemirror/commands";
import {
  HighlightStyle,
  LanguageDescription,
  bracketMatching,
  defaultHighlightStyle,
  foldGutter,
  foldKeymap,
  indentOnInput,
  indentUnit,
  syntaxHighlighting,
} from "@codemirror/language";
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completeAnyWord,
} from "@codemirror/autocomplete";
import {
  closeSearchPanel,
  highlightSelectionMatches,
  openSearchPanel,
  search,
  searchKeymap,
} from "@codemirror/search";
import { tags } from "@lezer/highlight";
import EditorSearchPanel from "./EditorSearchPanel.vue";
import { registerEditable } from "../../utils/editableTarget";
import { editorLanguages } from "../../utils/editorLanguages";
import { resolveEditorTabWidth } from "../../config/preferenceOptions";
import { useSettingsStore } from "../../stores/settingsStore";

const props = defineProps({
  content: {
    type: String,
    default: "",
  },
  filename: {
    type: String,
    default: "",
  },
  // 打开时光标放在哪一行哪一列（{ line, column }，从 1 数），并滚到可视区中间
  initialPosition: {
    type: Object,
    default: null,
  },
  // 只读时仍能选中、复制、搜索，只是改不了
  readOnly: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(["change", "save", "language-change", "cursor-change"]);

const settingsStore = useSettingsStore();
const host = ref(null);
const searchPanel = ref(null);
const searchOpen = ref(false);
const editorView = shallowRef(null);
// 搜索面板分开听两种变化：文档变了才要重扫全文，光标动了只用在已有结果里找「当前第几个」
const docVersion = ref(0);
const selectionVersion = ref(0);
const languageCompartment = new Compartment();
// 可配置的部分各占一个 compartment：改设置时只重配这几条，文档、撤销历史和光标都不受影响
const wrapCompartment = new Compartment();
const indentCompartment = new Compartment();
const lineNumberCompartment = new Compartment();
const activeLineCompartment = new Compartment();
const bracketMatchingCompartment = new Compartment();
const closeBracketsCompartment = new Compartment();
const completionCompartment = new Compartment();
const whitespaceCompartment = new Compartment();
let view = null;
let languageLoadToken = 0;
let activeLanguageName = null;

// 颜色都是 CSS 变量，值由 RemoteFileEditor 按当前终端主题算好（terminalThemes.js 的 buildEditorTheme），
// 换主题、切明暗时不用重建编辑器
const syntaxHighlightTheme = HighlightStyle.define([
  {
    tag: [tags.keyword, tags.controlKeyword, tags.definitionKeyword, tags.moduleKeyword],
    color: "var(--xin-syntax-keyword)",
  },
  {
    tag: [tags.string, tags.special(tags.string), tags.regexp],
    color: "var(--xin-syntax-string)",
  },
  {
    tag: [tags.number, tags.bool, tags.null, tags.atom],
    color: "var(--xin-syntax-number)",
  },
  {
    tag: [tags.comment, tags.lineComment, tags.blockComment, tags.docComment],
    color: "var(--xin-syntax-comment)",
    fontStyle: "italic",
  },
  {
    tag: [tags.function(tags.variableName), tags.definition(tags.variableName)],
    color: "var(--xin-syntax-function)",
  },
  {
    tag: [tags.typeName, tags.className, tags.namespace],
    color: "var(--xin-syntax-type)",
  },
  {
    tag: [tags.propertyName, tags.attributeName, tags.tagName],
    color: "var(--xin-syntax-property)",
  },
  {
    tag: [tags.operator, tags.operatorKeyword, tags.punctuation, tags.bracket],
    color: "var(--xin-syntax-operator)",
  },
  {
    tag: [tags.meta, tags.processingInstruction],
    color: "var(--xin-syntax-meta)",
  },
  {
    tag: tags.heading,
    color: "var(--xin-syntax-function)",
    fontWeight: "bold",
  },
  {
    tag: [tags.link, tags.url],
    color: "var(--xin-syntax-type)",
    textDecoration: "underline",
  },
  { tag: tags.strong, fontWeight: "bold" },
  { tag: tags.emphasis, fontStyle: "italic" },
  {
    tag: tags.invalid,
    color: "var(--xin-syntax-invalid)",
    backgroundColor: "var(--xin-editor-invalid)",
  },
]);

const languageByName = new Map(editorLanguages.map((description) => [description.name, description]));
const shellConfigFilenames = new Set([
  ".bash_profile",
  ".bashrc",
  ".envrc",
  ".profile",
  ".zprofile",
  ".zshrc",
]);
const propertiesConfigFilenames = new Set([
  "ssh_config",
  "sshd_config",
  "system.conf",
  "user.conf",
]);
const propertiesConfigExtension = /\.(?:cfg|cnf|conf|config|mount|path|service|slice|socket|swap|target|timer)$/i;

onMounted(() => {
  view = new EditorView({
    parent: host.value,
    state: createEditorState(props.content),
  });
  editorView.value = view;
  registerEditable(view.contentDOM, createEditableCommands(view));
  view.focus();
  revealInitialPosition();
  emitCursorPosition(view.state);
  loadLanguage(props.filename);
});

onBeforeUnmount(() => {
  languageLoadToken += 1;
  editorView.value = null;
  view?.destroy();
  view = null;
});

// 弹窗保持挂载时切换文件：整体重建 state，同时重置撤销历史
watch(
  [() => props.content, () => props.filename],
  ([content, filename], [previousContent, previousFilename]) => {
    if (!view) return;

    // 换了文件必须重建（即使内容碰巧相同），否则撤销历史和光标会串文件
    if (
      filename !== previousFilename ||
      (content !== previousContent && view.state.doc.toString() !== content)
    ) {
      searchOpen.value = false;
      view.setState(createEditorState(content));
      activeLanguageName = null;
      revealInitialPosition();
      emitCursorPosition(view.state);
    }

    if (content !== previousContent || filename !== previousFilename) {
      loadLanguage(filename);
    }
  },
);

// 设置里改了编辑器选项就重配对应的 compartment：文档、撤销历史和滚动位置都还在
watch(
  () => [
    settingsStore.editorWordWrap,
    settingsStore.editorIndentSize,
    settingsStore.editorLineNumbers,
    settingsStore.editorHighlightActiveLine,
    settingsStore.editorBracketMatching,
    settingsStore.editorAutocomplete,
    settingsStore.editorCloseBrackets,
    settingsStore.editorHighlightWhitespace,
  ],
  () => applyEditorOptions(),
);

function createEditorState(doc) {
  return EditorState.create({
    doc,
    extensions: [
      keymap.of([
        {
          key: "Mod-s",
          run: () => {
            emit("save");
            return true;
          },
        },
        {
          key: "Mod-f",
          run: () => openSearch(),
        },
        {
          key: "Escape",
          run: () => {
            if (!searchOpen.value) return false;
            closeSearch();
            return true;
          },
        },
        indentWithTab,
      ]),
      // 查找/替换 UI 用自定义的 EditorSearchPanel：这里只挂一个隐藏锚点，
      // 让 CodeMirror 维持「面板已打开」的内部状态来驱动全文匹配高亮
      search({
        top: true,
        scrollToMatch: (range) => EditorView.scrollIntoView(range, { y: "center" }),
        createPanel: () => {
          const dom = document.createElement("div");
          dom.className = "cm-xin-search-anchor";
          dom.setAttribute("aria-hidden", "true");
          return { dom, top: true };
        },
      }),
      // 编辑体验和 codemirror 的 basicSetup 对齐；能单独关掉的那几条分别装进 compartment，
      // 其余（撤销历史、特殊字符可视化、多选、矩形选择……）始终打开。
      // 先后有讲究：行号要排在折叠标记前面，两列才是「行号、折叠」的次序；
      // 闭合括号要排在默认按键前面，退格才轮得到它把成对的括号一起删掉
      lineNumberCompartment.of(lineNumberExtension()),
      activeLineCompartment.of(activeLineExtensions()),
      foldGutter(),
      closeBracketsCompartment.of(closeBracketsExtensions()),
      highlightSpecialChars(),
      history(),
      drawSelection(),
      dropCursor(),
      EditorState.allowMultipleSelections.of(true),
      indentOnInput(),
      syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
      syntaxHighlighting(syntaxHighlightTheme),
      rectangularSelection(),
      crosshairCursor(),
      highlightSelectionMatches(),
      keymap.of([
        ...defaultKeymap,
        ...searchKeymap,
        ...historyKeymap,
        ...foldKeymap,
      ]),
      wrapCompartment.of(wrapExtension()),
      indentCompartment.of(indentExtensions()),
      bracketMatchingCompartment.of(bracketMatchingExtension()),
      whitespaceCompartment.of(whitespaceExtension()),
      completionCompartment.of(completionExtensions()),
      EditorState.readOnly.of(props.readOnly),
      languageCompartment.of([]),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) {
          emit("change");
          docVersion.value += 1;
        }
        if (update.docChanged || update.selectionSet) {
          emitCursorPosition(update.state);
          selectionVersion.value += 1;
        }
      }),
    ],
  });
}

// —— 可配置的几条扩展：每次都是从设置现算，重配时也只碰自己那一条 ——

function wrapExtension() {
  return settingsStore.editorWordWrap ? EditorView.lineWrapping : [];
}

function indentExtensions() {
  const size = settingsStore.editorIndentSize;
  return [EditorState.tabSize.of(resolveEditorTabWidth(size)), indentUnit.of(" ".repeat(size))];
}

function lineNumberExtension() {
  return settingsStore.editorLineNumbers ? lineNumbers() : [];
}

// 行号那一格的底色跟正文的当前行是一体的，只关正文会剩半截
function activeLineExtensions() {
  return settingsStore.editorHighlightActiveLine ? [highlightActiveLine(), highlightActiveLineGutter()] : [];
}

function bracketMatchingExtension() {
  return settingsStore.editorBracketMatching ? bracketMatching() : [];
}

// 括号自动闭合（打 ( 补 )）连同它的 Backspace / Enter 规则一起开关：
// 只撤掉输入规则、留下键位的话，退格会去删一个根本不存在的配对
function closeBracketsExtensions() {
  return settingsStore.editorCloseBrackets ? [closeBrackets(), keymap.of(closeBracketsKeymap)] : [];
}

function whitespaceExtension() {
  return settingsStore.editorHighlightWhitespace ? highlightWhitespace() : [];
}

// 语言包自己会提供补全（languageData 里的 autocomplete）；再叠一层「文档里出现过的词」，
// 纯文本配置、日志、脚本片段也有候选。补全的快捷键由 autocompletion 自己带着，关掉时一起撤掉
function completionExtensions() {
  if (!settingsStore.editorAutocomplete) return [];
  return [
    autocompletion(),
    EditorState.languageData.of(() => [{ autocomplete: completeAnyWord }]),
  ];
}

function applyEditorOptions() {
  if (!view) return;
  view.dispatch({
    effects: [
      wrapCompartment.reconfigure(wrapExtension()),
      indentCompartment.reconfigure(indentExtensions()),
      lineNumberCompartment.reconfigure(lineNumberExtension()),
      activeLineCompartment.reconfigure(activeLineExtensions()),
      closeBracketsCompartment.reconfigure(closeBracketsExtensions()),
      bracketMatchingCompartment.reconfigure(bracketMatchingExtension()),
      whitespaceCompartment.reconfigure(whitespaceExtension()),
      completionCompartment.reconfigure(completionExtensions()),
    ],
  });
}

// 给右键菜单用：撤销历史和选区都在 CodeMirror 自己手里，浏览器的 execCommand 碰不到
function createEditableCommands(editor) {
  return {
    read: () => ({
      canEdit: !editor.state.readOnly,
      hasSelection: editor.state.selection.ranges.some((range) => !range.empty),
      hasText: editor.state.doc.length > 0,
      canCopy: true,
    }),
    focus: () => editor.focus(),
    undo: () => undo(editor),
    redo: () => redo(editor),
    selectAll: () => selectAll(editor),
    selectedText: () => editor.state.selection.ranges
      .map((range) => editor.state.sliceDoc(range.from, range.to))
      .join(editor.state.lineBreak),
    insert: (text) => editor.dispatch(editor.state.replaceSelection(text), {
      scrollIntoView: true,
      userEvent: text ? "input.paste" : "delete.cut",
    }),
  };
}

// 行列超出文档时收到最后一行、行尾：文件可能在报错之后被改短了
function revealInitialPosition() {
  const position = props.initialPosition;
  if (!view || !position?.line) return;

  const { doc } = view.state;
  const line = doc.line(Math.min(Math.max(position.line, 1), doc.lines));
  const anchor = line.from + Math.min(Math.max((position.column ?? 1) - 1, 0), line.length);
  view.dispatch({ selection: { anchor }, effects: EditorView.scrollIntoView(anchor, { y: "center" }) });
}

// 打开（或重新聚焦）搜索面板；有单行选区时预填为搜索词
function openSearch() {
  if (!view) return true;

  const selection = view.state.selection.main;
  let seed = "";
  if (!selection.empty && selection.to - selection.from <= 200) {
    const text = view.state.sliceDoc(selection.from, selection.to);
    if (!text.includes("\n")) seed = text;
  }

  openSearchPanel(view);
  searchOpen.value = true;
  nextTick(() => searchPanel.value?.activate(seed));
  return true;
}

function closeSearch() {
  searchOpen.value = false;
  if (view) {
    closeSearchPanel(view);
    view.focus();
  }
}

function resolveLanguageDescription(filename) {
  const basename = String(filename || "").split(/[\\/]/).pop();
  if (!basename) return null;

  const matchedLanguage = LanguageDescription.matchFilename(editorLanguages, basename);
  if (matchedLanguage) return matchedLanguage;

  const normalizedName = basename.toLowerCase();
  if (normalizedName === ".env" || normalizedName.startsWith(".env.")) {
    return languageByName.get("Properties files") ?? null;
  }
  if (shellConfigFilenames.has(normalizedName)) {
    return languageByName.get("Shell") ?? null;
  }
  if (
    propertiesConfigFilenames.has(normalizedName) ||
    propertiesConfigExtension.test(normalizedName)
  ) {
    return languageByName.get("Properties files") ?? null;
  }

  return null;
}

function emitCursorPosition(state) {
  const selection = state.selection.main;
  const line = state.doc.lineAt(selection.head);

  emit("cursor-change", {
    line: line.number,
    column: selection.head - line.from + 1,
    selectionLength: selection.to - selection.from,
  });
}

// 语言包按需懒加载（@codemirror/language-data 内部是动态 import，Vite 自动分包）
async function loadLanguage(filename) {
  const loadToken = ++languageLoadToken;
  const description = resolveLanguageDescription(filename);
  emit("language-change", description?.name ?? "");

  // 语言没变就不动 compartment，避免「清空再加载」导致的高亮闪烁
  if (!view || description?.name === activeLanguageName) return;

  if (!description) {
    activeLanguageName = null;
    view.dispatch({ effects: languageCompartment.reconfigure([]) });
    return;
  }

  try {
    const support = await description.load();
    if (!view || loadToken !== languageLoadToken) return;

    activeLanguageName = description.name;
    view.dispatch({ effects: languageCompartment.reconfigure(support) });
  } catch (error) {
    if (!view || loadToken !== languageLoadToken) return;

    activeLanguageName = null;
    view.dispatch({ effects: languageCompartment.reconfigure([]) });
    console.warn("[Xin SSH] editor language load failed", error);
  }
}

defineExpose({
  getContent: () => view?.state.doc.toString() ?? null,
  focus: () => view?.focus(),
  openSearch,
});
</script>

<template>
  <div class="code-editor-shell">
    <div ref="host" class="code-editor-host"></div>
    <Transition name="editor-search-pop">
      <EditorSearchPanel
        v-if="searchOpen && editorView"
        ref="searchPanel"
        :view="editorView"
        :doc-version="docVersion"
        :selection-version="selectionVersion"
        @close="closeSearch"
      />
    </Transition>
  </div>
</template>

<style scoped src="../../assets/css/code-editor.css"></style>
