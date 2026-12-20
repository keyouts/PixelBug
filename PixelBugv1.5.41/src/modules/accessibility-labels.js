// Access labels
(() => {
  const controls = "button, [role='button'], [role='tab'], [role='menuitem'], [role='option'], [role='checkbox'], [role='radio'], [role='switch'], [role='slider'], [role='combobox'], input, select, textarea, canvas, [tabindex]";

  function cleanText(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
  }

  function wordsFromId(id) {
    return cleanText(String(id || "").replace(/[-_]+/g, " ").replace(/\bbtn\b/gi, "button"));
  }

  function labelFor(control) {
    if (control.id) {
      const label = document.querySelector(`label[for="${CSS.escape(control.id)}"]`);
      if (label) return cleanText(label.textContent);
    }
    const wrapping = control.closest?.("label");
    if (wrapping) return cleanText(wrapping.textContent);
    return "";
  }

  function textFor(control) {
    const explicit = cleanText(control.getAttribute("data-aria-text"));
    if (explicit) return explicit;
    const linked = labelFor(control);
    if (linked) return linked;
    const title = cleanText(control.getAttribute("title"));
    if (title) return title;
    const placeholder = cleanText(control.getAttribute("placeholder"));
    if (placeholder) return placeholder;
    return wordsFromId(control.id) || cleanText(control.getAttribute("role")) || control.tagName.toLowerCase();
  }

  function hasName(control) {
    if (cleanText(control.getAttribute("aria-label")) || labelFor(control)) return true;
    const references = cleanText(control.getAttribute("aria-labelledby")).split(" ").filter(Boolean);
    if (references.some(id => cleanText(document.getElementById(id)?.textContent))) return true;
    if (control.matches("button, [role='button'], [role='tab'], [role='menuitem'], [role='option'], [role='checkbox'], [role='radio'], [role='switch']")) {
      const text = cleanText(control.textContent);
      if (text && !["×", "+", "−", "-", "✕", "⋮", "▸", "‹", "›"].includes(text)) return true;
    }
    return false;
  }

  function labelControl(control) {
    if (!(control instanceof HTMLElement) || control.closest('[aria-hidden="true"]') || control.matches('input[type="hidden"]')) return;
    if (control.matches(controls) && !hasName(control)) {
      control.setAttribute("aria-label", textFor(control));
    }
  }

  function applyLabels(root = document) {
    root.querySelectorAll?.(controls).forEach(labelControl);
  }

  function observe() {
    applyLabels();
    new MutationObserver(records => {
      records.forEach(record => {
        record.addedNodes.forEach(node => {
          if (!(node instanceof HTMLElement)) return;
          labelControl(node);
          applyLabels(node);
        });
      });
    }).observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", observe, { once: true });
  else observe();
})();
