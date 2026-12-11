(() => {
  "use strict";
  // Layout controller
  function create({ document, window, storage, storageKey, rearrangeBtn, setStatus, rearrangeAllowed }) {
    // Layout tools
    const DOCK_CARD_SELECTOR = ".rearrange-zone > .dock-card[data-dock-id]";
    let rearrangeMode = false;
    let draggedDockCard = null;
    let autoScrollFrame = null;
    let latestDragEvent = null;

    function dockZones() {
      return Array.from(document.querySelectorAll('.rearrange-zone[data-zone="left"], .rearrange-zone[data-zone="right"]'));
    }

    function dockCards() {
      return dockZones().flatMap(zone => Array.from(zone.querySelectorAll(DOCK_CARD_SELECTOR)));
    }

    function saveDockLayout() {
      const layout = {};
      dockZones().forEach(zone => {
        layout[zone.dataset.zone] = Array.from(zone.querySelectorAll(DOCK_CARD_SELECTOR)).map(card => card.dataset.dockId);
      });
      try { storage.setItem(storageKey, JSON.stringify(layout)); } catch { setStatus("Layout could not be saved."); }
    }

    function loadDockLayout() {
      try {
        const raw = storage.getItem(storageKey) || "{}";
        if (raw.length > 16384) return;
        const layout = JSON.parse(raw);
        if (!layout || typeof layout !== "object") return;
        const cards = new Map(dockCards().map(card => [card.dataset.dockId, card]));
        const used = new Set();
        dockZones().forEach(zone => {
          const ids = layout[zone.dataset.zone];
          if (!Array.isArray(ids)) return;
          ids.slice(0, cards.size).forEach(id => {
            if (typeof id !== "string" || used.has(id) || !cards.has(id)) return;
            used.add(id);
            zone.appendChild(cards.get(id));
          });
        });
      } catch (_err) {}
    }

    function syncRearrangeAvailability() {
      const allowed = rearrangeAllowed();
      if (!allowed && rearrangeMode) setRearrangeMode(false, false);
      if (rearrangeBtn) {
        rearrangeBtn.hidden = !allowed;
        rearrangeBtn.disabled = !allowed;
      }
    }

    function setRearrangeMode(enabled, announce = true) {
      const next = Boolean(enabled) && rearrangeAllowed();
      rearrangeMode = next;
      document.body.classList.toggle("rearrange-mode", next);
      rearrangeBtn.setAttribute("aria-pressed", String(next));
      rearrangeBtn.textContent = next ? "Done" : "Rearrange";
      dockCards().forEach(card => {
        card.draggable = next;
        const control = card.querySelector(".dock-move-control");
        if (control) control.hidden = !next;
        if (!next) card.classList.remove("dragging", "drag-over");
      });
      if (!next) {
        draggedDockCard = null;
        stopDockAutoScroll();
        dockZones().forEach(zone => zone.classList.remove("zone-ready"));
      }
      if (announce) setStatus(next ? "Rearrange Base Mode sidebars. Focus a Move button and use arrow keys. Canvas stays fixed." : "Layout saved.");
      if (!next) saveDockLayout();
    }

    function canDropCardInZone(card, zone) {
      return Boolean(card?.classList.contains("dock-card") && ["left", "right"].includes(zone?.dataset.zone || ""));
    }

    function cardAfterPointer(zone, x, y) {
      const cards = Array.from(zone.querySelectorAll(DOCK_CARD_SELECTOR)).filter(card => !card.classList.contains("dragging"));
      if (!cards.length) return null;

      return cards.reduce((closest, card) => {
        const box = card.getBoundingClientRect();
        const offset = y - box.top - box.height / 2;
        if (offset < 0 && offset > closest.offset) return { offset, card };
        return closest;
      }, { offset: Number.NEGATIVE_INFINITY, card: null }).card;
    }

    function stopDockAutoScroll() {
      if (autoScrollFrame) window.cancelAnimationFrame(autoScrollFrame);
      autoScrollFrame = null;
      latestDragEvent = null;
    }

    function runDockAutoScroll() {
      if (!latestDragEvent || !rearrangeMode) return stopDockAutoScroll();

      const margin = 82;
      const maxSpeed = 18;
      const y = latestDragEvent.clientY;
      const zones = dockZones();
      const activeZone = zones.find(zone => {
        const box = zone.getBoundingClientRect();
        return latestDragEvent.clientX >= box.left && latestDragEvent.clientX <= box.right;
      });

      let target = null;
      let delta = 0;

      if (activeZone) {
        const box = activeZone.getBoundingClientRect();
        const canScroll = activeZone.scrollHeight > activeZone.clientHeight;
        if (canScroll && y < box.top + margin) {
          target = activeZone;
          delta = -Math.ceil(maxSpeed * (1 - Math.max(0, y - box.top) / margin));
        } else if (canScroll && y > box.bottom - margin) {
          target = activeZone;
          delta = Math.ceil(maxSpeed * (1 - Math.max(0, box.bottom - y) / margin));
        }
      }

      if (!target && y < margin) {
        target = document.scrollingElement || document.documentElement;
        delta = -Math.ceil(maxSpeed * (1 - Math.max(0, y) / margin));
      } else if (!target && y > window.innerHeight - margin) {
        target = document.scrollingElement || document.documentElement;
        delta = Math.ceil(maxSpeed * (1 - Math.max(0, window.innerHeight - y) / margin));
      }

      if (target && delta) target.scrollTop += delta;
      autoScrollFrame = window.requestAnimationFrame(runDockAutoScroll);
    }

    // Keyboard movement
    function moveCard(card, key, control) {
      if (!rearrangeMode || !dockCards().includes(card)) return;
      const zone = card.parentElement;
      const zones = dockZones();
      const siblings = Array.from(zone.querySelectorAll(DOCK_CARD_SELECTOR));
      const index = siblings.indexOf(card);
      if (key === "ArrowUp" && index > 0) zone.insertBefore(card, siblings[index - 1]);
      else if (key === "ArrowDown" && index < siblings.length - 1) zone.insertBefore(card, siblings[index + 1].nextSibling);
      else if (key === "ArrowLeft" && zone !== zones[0]) zones[0].appendChild(card);
      else if (key === "ArrowRight" && zone !== zones[1]) zones[1].appendChild(card);
      else return;
      control.focus({ preventScroll: true });
      const moved = Array.from(card.parentElement.querySelectorAll(DOCK_CARD_SELECTOR));
      setStatus(`${control.getAttribute("aria-label")} moved to ${card.parentElement.dataset.zone} sidebar, position ${moved.indexOf(card) + 1} of ${moved.length}.`);
      saveDockLayout();
    }

    function setupDockRearrange() {
      dockCards().forEach(card => {
        card.draggable = rearrangeMode;
        if (card.querySelector(".dock-move-control")) return;
        const control = document.createElement("button");
        control.type = "button";
        control.className = "dock-move-control";
        control.hidden = !rearrangeMode;
        control.textContent = "Move";
        const name = card.querySelector("h2, h3")?.textContent.trim() || card.dataset.dockId.replaceAll("-", " ");
        control.setAttribute("aria-label", `Move ${name}`);
        control.setAttribute("aria-describedby", "dock-rearrange-help");
        control.setAttribute("aria-keyshortcuts", "ArrowUp ArrowDown ArrowLeft ArrowRight");
        control.addEventListener("keydown", event => {
          if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) return;
          event.preventDefault(); event.stopPropagation(); moveCard(card, event.key, control);
        });
        control.addEventListener("click", () => setStatus("Use arrow keys to move this section."));
        card.prepend(control);
      });

      dockZones().forEach(zone => {
        zone.addEventListener("dragstart", event => {
          const card = event.target.closest(DOCK_CARD_SELECTOR);
          if (!card || !zone.contains(card) || !rearrangeMode) return event.preventDefault();
          draggedDockCard = card;
          card.classList.add("dragging");
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", card.dataset.dockId || "dock-card");
          setStatus("Drag Base Mode blocks within or between the sidebars.");
        });

        zone.addEventListener("dragend", event => {
          const card = event.target.closest(DOCK_CARD_SELECTOR);
          if (card) card.classList.remove("dragging");
          dockCards().forEach(item => item.classList.remove("drag-over"));
          draggedDockCard = null;
          stopDockAutoScroll();
          if (rearrangeMode) saveDockLayout();
        });

        zone.addEventListener("dragenter", event => {
          if (!rearrangeMode || !draggedDockCard || !canDropCardInZone(draggedDockCard, zone)) return;
          event.preventDefault();
          zone.classList.add("zone-ready");
        });

        zone.addEventListener("dragleave", event => {
          if (!zone.contains(event.relatedTarget)) zone.classList.remove("zone-ready");
        });

        zone.addEventListener("dragover", event => {
          if (!rearrangeMode || !draggedDockCard || !canDropCardInZone(draggedDockCard, zone)) return;
          event.preventDefault();
          latestDragEvent = event;
          if (!autoScrollFrame) autoScrollFrame = window.requestAnimationFrame(runDockAutoScroll);

          const after = cardAfterPointer(zone, event.clientX, event.clientY);
          if (after == null) zone.appendChild(draggedDockCard);
          else zone.insertBefore(draggedDockCard, after);
        });

        zone.addEventListener("drop", event => {
          if (!rearrangeMode || !draggedDockCard || !canDropCardInZone(draggedDockCard, zone)) return;
          event.preventDefault();
          zone.classList.remove("zone-ready");
          saveDockLayout();
        });
      });
    }



    // Card collapse
    function setupCollapsibleCards(selector, titleSelector, storagePrefix) {
      document.querySelectorAll(selector).forEach((card, index) => {
        if (card.dataset.collapseReady === "1") return;
        const title = card.querySelector(titleSelector);
        if (!title) return;

        const labelText = title.textContent.replace("↕", "").trim() || "Section";
        const key = `${storagePrefix}-${card.dataset.dockId || index}`;
        const header = document.createElement("div");
        header.className = "dock-header";

        const label = document.createElement("span");
        label.className = "dock-header-title";
        label.textContent = labelText;

        const toggle = document.createElement("button");
        toggle.className = "collapse-toggle";
        toggle.type = "button";
        toggle.setAttribute("aria-label", `Collapse ${labelText}`);

        card.classList.add("collapsible");
        card.dataset.collapseReady = "1";
        title.hidden = true;
        header.append(label, toggle);
        card.prepend(header);

        const setCollapsed = collapsed => {
          card.classList.toggle("collapsed", collapsed);
          toggle.textContent = collapsed ? "▸" : "▾";
          toggle.setAttribute("aria-expanded", String(!collapsed));
          toggle.setAttribute("aria-label", `${collapsed ? "Expand" : "Collapse"} ${labelText}`);
          try { storage.setItem(key, collapsed ? "1" : "0"); } catch {}
        };

        let collapsed = false;
        try { collapsed = storage.getItem(key) === "1"; } catch {}
        setCollapsed(collapsed);
        header.addEventListener("click", event => {
          event.preventDefault();
          setCollapsed(!card.classList.contains("collapsed"));
        });
      });
    }

    return { loadDockLayout, syncRearrangeAvailability, setupDockRearrange, setupCollapsibleCards, toggle: () => setRearrangeMode(!rearrangeMode) };
  }
  window.PixelBugDockLayout = { create };
})();
