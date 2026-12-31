"use strict";

const PixelBugListboxAccess = (() => {
  // Focus preservation
  function reset(list, documentRef = document) {
    if (list.contains(documentRef.activeElement)) list.focus({ preventScroll: true });
    list.replaceChildren();
    list.removeAttribute("aria-activedescendant");
  }

  // Option semantics
  function append(list, button, id, selected) {
    button.id = id;
    button.tabIndex = -1;
    button.setAttribute("role", "option");
    button.setAttribute("aria-selected", String(Boolean(selected)));
    list.appendChild(button);
    if (selected) list.setAttribute("aria-activedescendant", id);
  }

  return Object.freeze({ reset, append });
})();
if (typeof module !== "undefined" && module.exports) module.exports = PixelBugListboxAccess;
