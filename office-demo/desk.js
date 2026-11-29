"use strict";

const KEY = "yohaku-office-demo.v1:" + (typeof location === "undefined" ? "test" : location.pathname);
const categories = [
  { id: "all", name: "すべて", scope: "すべての記録" },
  { id: "work", name: "作業", scope: "作業の記録" },
  { id: "decision", name: "判断", scope: "判断の記録" },
  { id: "verification", name: "検証", scope: "検証の記録" },
];
const entryCategories = categories.slice(1);
const dateFormat = new Intl.DateTimeFormat("ja-JP", { dateStyle: "medium", timeStyle: "short" });

function workLink(text) {
  const value = String(text).trim();
  if (!value) return "";
  if (/^https:\/\/chatgpt\.com\/c\/[A-Za-z0-9-]+\/?$/.test(value)) return value;
  if (/^codex:\/\/threads\/[A-Za-z0-9_-]+$/.test(value)) return value;
  return null;
}

function restart(project) {
  return [
    "プロジェクト：" + project.name,
    "次にやること：" + (project.next || "（未記入）"),
    project.memo ? "前回の判断・引き継ぎ：" + project.memo : "",
  ].filter(Boolean).join("\n");
}

function validEntry(entry) {
  return entry && entryCategories.some(category => category.name === entry.kind) &&
    typeof entry.text === "string" && !!entry.text.trim() && entry.text.length <= 1600 &&
    typeof entry.at === "string" && Number.isFinite(Date.parse(entry.at));
}

function parseProjects(raw) {
  const projects = JSON.parse(raw ?? "[]");
  if (!Array.isArray(projects)) throw new Error("Invalid project list");
  return projects.map(project => {
    if (!project || ["name", "next", "memo", "link"].some(key => typeof project[key] !== "string") ||
        workLink(project.link) === null) throw new Error("Invalid project");
    const entries = project.entries === undefined ? [] : project.entries;
    if (!Array.isArray(entries) || !entries.every(validEntry)) throw new Error("Invalid journal");
    return { ...project, entries };
  });
}

function journalMarkdown(project) {
  const heading = project.name.replace(/[\\*_#<>\[\]]/g, "\\$&");
  const records = project.entries.map(({ at, kind, text }) =>
    "### " + dateFormat.format(new Date(at)) + " " + kind + "\n\n" + text,
  );
  return ["# " + heading, "## 開発記録", ...records].join("\n\n") + "\n";
}

function blankProject(name = "開発ノート") {
  return { name, next: "", memo: "", link: "", entries: [] };
}

function boot() {
  const $ = id => document.getElementById(id);
  const say = (text, element = $("status")) => { element.textContent = text; };
  let projects = [];
  let snapshot = null;
  let usable = true;
  let projectIndex = 0;
  let selected = categories[0];
  let office = null;

  function officeFallback() {
    office = null;
    $("viewport").dataset.scene = "fallback";
    $("office-unavailable").hidden = false;
    for (const id of ["office-canvas", "office-light", "office-sensitivity", "office-home", "office-walk", "office-motion", "office-keys", "office-near"]) $(id).hidden = true;
    for (const element of document.querySelectorAll(".office-dpad,.office-reticle")) element.hidden = true;
  }

  function openOfficeDesk(id) {
    office?.clear();
    chooseCategory(id);
    setLog(true, true);
  }

  let deleteSelection = null;
  let immersive = false;

  try {
    snapshot = localStorage.getItem(KEY);
    projects = parseProjects(snapshot);
  } catch {
    usable = false;
    say("保存データを開けませんでした。ブラウザーの保存設定を確認してください。");
  }

  function persist(next, feedback) {
    if (!usable) {
      say("このブラウザーでは記録を保存できません。", feedback);
      return false;
    }
    try {
      if (localStorage.getItem(KEY) !== snapshot) {
        say("別のタブで記録が変わりました。入力を控え、ページを開き直してください。", feedback);
        return false;
      }
      const updated = JSON.stringify(next);
      localStorage.setItem(KEY, updated);
      snapshot = updated;
      projects = next;
      return true;
    } catch {
      say("記録の保存に失敗しました。入力は保持しています。", feedback);
      return false;
    }
  }

  function project() {
    return projects[projectIndex] ?? blankProject();
  }

  function replaceProject(updated, feedback) {
    const next = [...projects];
    next[projectIndex] = updated;
    return persist(next, feedback);
  }

  function buildEntry(item) {
    const category = entryCategories.find(candidate => candidate.name === item.kind);
    const li = document.createElement("li");
    li.className = "entry";
    li.dataset.category = category.id;
    const header = document.createElement("div");
    header.className = "entry-header";
    const kind = document.createElement("strong");
    kind.textContent = item.kind;
    const stamp = document.createElement("time");
    stamp.dateTime = item.at;
    stamp.textContent = dateFormat.format(new Date(item.at));
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "delete-entry";
    remove.textContent = "×";
    remove.title = "この記録を削除";
    remove.setAttribute("aria-label", item.kind + "の記録を削除：" + item.text.slice(0, 48));
    remove.addEventListener("click", () => {
      const current = project();
      const excerpt = item.text.replace(/\s+/g, " ").slice(0, 90);
      confirmDeletion("「" + excerpt + "」を削除します。", feedback => {
        const entries = current.entries.filter(candidate => candidate !== item);
        if (!replaceProject({ ...current, entries }, feedback)) return false;
        renderLog();
        return true;
      }, $("close-log"));
    });
    const text = document.createElement("p");
    text.textContent = item.text;
    header.append(kind, stamp, remove);
    li.append(header, text);
    return li;
  }

  function renderLog() {
    const { entries } = project();
    const visible = selected.id === "all" ? entries : entries.filter(item => item.kind === selected.name);
    $("scope-label").textContent = selected.scope;
    $("log-count").textContent = visible.length + " 件";
    $("log-entries").replaceChildren(...visible.map(buildEntry));
    $("empty-log").hidden = visible.length !== 0;
    $("export").hidden = entries.length === 0;

  }

  function renderProjectPicker() {
    const choices = projects.map((item, index) => new Option(item.name, String(index)));
    $("project-picker").replaceChildren(...(choices.length ? choices : [new Option("プロジェクトなし", "0")]));
    $("project-picker").value = String(projectIndex);
    $("project-picker").disabled = !choices.length;
    $("delete-project").disabled = !choices.length;
  }

  function renderProject() {
    renderProjectPicker();
    const current = project();
    $("next-text").value = current.next;
    $("copy-fallback").value = "";
    $("copy-fallback").hidden = true;
    $("previous-memo").textContent = current.memo;
    $("previous-memo").hidden = !current.memo;
    const link = workLink(current.link);
    $("previous-chat").hidden = !link;
    if (link) $("previous-chat").href = link;
    else $("previous-chat").removeAttribute("href");
    renderLog();
  }

  function chooseCategory(id) {
    selected = categories.find(category => category.id === id) ?? categories[0];
    for (const button of document.querySelectorAll("[data-office-desk]")) {
      if (button.dataset.officeDesk === selected.id) button.setAttribute("aria-current", "true");
      else button.removeAttribute("aria-current");
    }
    renderLog();
  }

  function setLog(open, moveFocus = false) {
    if (open) office?.clear();
    $("log-panel").hidden = !open;
    $("toggle-log").setAttribute("aria-expanded", String(open));
    if (moveFocus) (open ? $("close-log") : $("toggle-log")).focus({ preventScroll: true });
  }

  function setImmersive(enabled) {
    immersive = enabled;
    document.body.toggleAttribute("data-immersive", enabled);
    $("fullscreen").setAttribute("aria-pressed", String(enabled));
    $("fullscreen-label").textContent = enabled ? "全画面を終了" : "全画面";
    if (enabled) setLog(false);
  }

  $("toggle-log").addEventListener("click", () => setLog($("log-panel").hidden, true));
  $("close-log").addEventListener("click", () => setLog(false, true));
  $("fullscreen").addEventListener("click", async () => {
    if (immersive) {
      if (document.fullscreenElement) {
        try { await document.exitFullscreen(); } catch { return; }
      }
      setImmersive(false);
      return;
    }
    setImmersive(true);
    try {
      await document.documentElement.requestFullscreen();
    } catch {
      // The viewport-only view remains usable if the browser denies fullscreen.
    }
  });
  document.addEventListener("fullscreenchange", () => setImmersive(!!document.fullscreenElement));
  document.addEventListener("keydown", event => {
    if (event.defaultPrevented || document.querySelector("dialog[open]")) return;
    if (event.key !== "Escape") return;
    if (!$("log-panel").hidden) setLog(false, true);
    else if (immersive && !document.fullscreenElement) setImmersive(false);
  });

  for (const button of document.querySelectorAll("[data-office-desk]")) {
    button.addEventListener("click", () => openOfficeDesk(button.dataset.officeDesk));
  }
  function showWalking(active) {
    $("viewport").toggleAttribute("data-walking", active);
    $("office-walk").setAttribute("aria-pressed", String(active));
    $("office-walk").textContent = active ? "散策中" : "散策する";
  }
  $("office-home").addEventListener("click", () => {
    office?.reset();
    showWalking(false);
    $("office-canvas").focus({ preventScroll: true });
  });
  $("office-walk").addEventListener("click", () => {
    setLog(false);
    office?.walk();
  });
  $("office-motion").addEventListener("click", () => office?.toggleMotion());
  const sensitivity = { drag: 1, arrows: 1 };
  for (const kind of Object.keys(sensitivity)) {
    const slider = $(kind + "-sensitivity");
    const output = $(kind + "-percent");
    const key = "yohaku.viewSensitivity." + kind;
    try {
      const stored = Number(localStorage.getItem(key));
      if (stored >= Number(slider.min) && stored <= Number(slider.max)) slider.value = String(stored);
    } catch { /* The controls also work for the current visit without storage. */ }
    function applyValue() {
      sensitivity[kind] = slider.valueAsNumber / 100;
      output.value = slider.value + "%";
      slider.setAttribute("aria-valuetext", output.value);
    }
    applyValue();
    slider.addEventListener("input", () => {
      applyValue();
      try { localStorage.setItem(key, slider.value); } catch { /* Keep the session value. */ }
    });
  }
  $("office-sensitivity").addEventListener("click", () => {
    office?.clear();
    $("sensitivity-dialog").showModal();
  });
  $("reset-sensitivity").addEventListener("click", () => {
    for (const kind of Object.keys(sensitivity)) {
      const slider = $(kind + "-sensitivity");
      slider.value = slider.defaultValue;
      slider.dispatchEvent(new Event("input"));
    }
  });
  $("office-light").addEventListener("click", () => {
    const evening = office?.toggleLight();
    $("office-light").setAttribute("aria-pressed", String(!!evening));
    $("office-light").textContent = evening ? "昼の照明" : "夜の照明";
  });
  try {
    office = globalThis.createWalkOffice?.({
      canvas: $("office-canvas"),
      sensitivity,
      focusDesk: openOfficeDesk,
      onUnavailable: officeFallback,
      onMovement: () => showWalking(true),
      onMotionChange(active, fromSystem) {
        const button = $("office-motion");
        const label = fromSystem ? "OSの設定でキャラクターの動きを停止中" : active ? "キャラクターの動きを停止" : "キャラクターの動きを再生";
        button.textContent = active ? "Ⅱ" : "▶";
        button.title = label;
        button.setAttribute("aria-label", label);
        button.setAttribute("aria-pressed", String(active));
        button.disabled = fromSystem;
      },
    });
  } catch (error) {
    console.error("Could not set up the office", error);
  }
  if (office) $("viewport").dataset.scene = "webgl";
  else officeFallback();

  function hasNextDraft() {
    return $("next-text").value.trim() !== project().next;
  }

  $("project-picker").addEventListener("change", event => {
    if (hasNextDraft() && !window.confirm("保存していないメモを破棄して切り替えますか？")) {
      event.target.value = String(projectIndex);
      return;
    }
    projectIndex = Number(event.target.value);
    renderProject();
    say("");
  });

  $("new-entry").addEventListener("click", () => {
    office?.clear();
    if (!$("entry-text").value.trim() && selected.id !== "all") $("entry-kind").value = selected.name;
    say("", $("entry-status"));
    $("entry-dialog").showModal();
  });
  $("new-project").addEventListener("click", () => {
    say("", $("project-status"));
    $("project-dialog").showModal();
  });
  for (const button of document.querySelectorAll("[data-close]")) {
    button.addEventListener("click", () => $(button.dataset.close).close());
  }

  function confirmDeletion(description, apply, focusAfter) {
    deleteSelection = { apply, focusAfter };
    say(description, $("delete-description"));
    say("", $("delete-status"));
    $("delete-dialog").showModal();
  }

  $("delete-project").addEventListener("click", () => {
    const current = projects[projectIndex];
    if (!current) return;
    confirmDeletion("プロジェクト「" + current.name + "」と、その記録 " + current.entries.length + " 件・再開メモを削除します。", feedback => {
      const remaining = projects.filter(item => item !== current);
      if (!persist(remaining, feedback)) return false;
      projectIndex = Math.max(0, Math.min(projectIndex, projects.length - 1));
      renderProject();
      return true;
    }, $("new-project"));
  });
  $("delete-form").addEventListener("submit", event => {
    event.preventDefault();
    if (!deleteSelection) return;
    const { apply, focusAfter } = deleteSelection;
    if (!apply($("delete-status"))) return;
    $("delete-dialog").close();
    focusAfter.focus({ preventScroll: true });
    say("削除しました。");
  });
  $("delete-dialog").addEventListener("close", () => { deleteSelection = null; });

  $("project-form").addEventListener("submit", event => {
    event.preventDefault();
    const name = $("project-name").value.trim();
    if (!name) {
      say("プロジェクト名を入力してください。", $("project-status"));
      return;
    }
    if (projects.some(item => item.name === name)) {
      say("同じ名前のプロジェクトが既にあります。", $("project-status"));
      return;
    }
    if (hasNextDraft() && !window.confirm("保存していないメモを破棄して切り替えますか？")) return;
    if (persist([...projects, blankProject(name)], $("project-status"))) {
      projectIndex = projects.length - 1;
      $("project-form").reset();
      $("project-dialog").close();
      renderProject();
      say("プロジェクトを追加しました。");
    }
  });

  $("entry-form").addEventListener("submit", event => {
    event.preventDefault();
    const item = { kind: $("entry-kind").value, text: $("entry-text").value.trim(), at: new Date().toISOString() };
    if (!validEntry(item)) {
      say("記録の内容を入力してください。", $("entry-status"));
      return;
    }
    const current = project();
    if (replaceProject({ ...current, entries: [item, ...current.entries] }, $("entry-status"))) {
      $("entry-form").reset();
      $("entry-dialog").close();
      if (selected.id !== "all" && selected.name !== item.kind) {
        chooseCategory(entryCategories.find(category => category.name === item.kind).id);
      } else {
        renderLog();
      }
      renderProjectPicker();
      setLog(true);
      say("記録を保存しました。");
    }
  });

  $("next-form").addEventListener("submit", event => {
    event.preventDefault();
    const next = $("next-text").value.trim();
    if (replaceProject({ ...project(), next }, $("status"))) {
      $("next-text").value = next;
      renderProjectPicker();
      say("再開メモを保存しました。");
    }
  });

  $("copy-next").addEventListener("click", async () => {
    const text = restart({ ...project(), next: $("next-text").value.trim() });
    try {
      await navigator.clipboard.writeText(text);
      say("再開メモをコピーしました。");
    } catch {
      const box = $("copy-fallback");
      box.value = text;
      box.hidden = false;
      box.focus();
      box.select();
      say("表示した再開メモをコピーしてください。");
    }
  });

  $("export").addEventListener("click", () => {
    const current = project();
    const blob = new Blob([journalMarkdown(current)], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = current.name.replace(/[<>:"/\\|?*]/g, "_") + "-開発記録.md";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    say("Markdownファイルをダウンロードします。");
  });

  window.addEventListener("beforeunload", event => {
    if (hasNextDraft() || $("entry-text").value.trim() || $("project-name").value.trim()) {
      event.preventDefault();
      event.returnValue = "";
    }
  });
  renderProject();
}

if (typeof document !== "undefined") document.addEventListener("DOMContentLoaded", boot);
if (typeof module !== "undefined") module.exports = { workLink, restart, parseProjects, journalMarkdown };
