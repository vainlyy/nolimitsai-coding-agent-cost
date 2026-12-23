/* Coding Agent Cost Lab — vanilla JS, no dependencies, works over file:// */
(function () {
  "use strict";

  var DATA = window.CALC_DATA;
  var MAX_MODELS = 4;

  // ---- element refs ------------------------------------------------------
  var freshInput = document.getElementById("fresh-input");
  var cachedInput = document.getElementById("cached-input");
  var outputTokens = document.getElementById("output-tokens");
  var totalPromptEl = document.getElementById("total-prompt");
  var cacheShareEl = document.getElementById("cache-share");
  var inputWarning = document.getElementById("input-warning");
  var presetRow = document.getElementById("presets");
  var modelList = document.getElementById("model-list");
  var modelSearch = document.getElementById("model-search");
  var familyFilter = document.getElementById("family-filter");
  var selectCount = document.getElementById("select-count");
  var resultsEl = document.getElementById("results");
  var resultsEmpty = document.getElementById("results-empty");

  // ---- helpers -----------------------------------------------------------
  function toInt(v) {
    var n = parseInt(v, 10);
    return isFinite(n) && n >= 0 ? n : 0;
  }

  function fmtInt(n) {
    return n.toLocaleString("en-US");
  }

  // Per-request costs are tiny; keep precision visible without clutter.
  function fmtUSD(x) {
    if (x === 0) return "$0.00";
    if (x >= 1) return "$" + x.toFixed(2);
    if (x >= 0.000001) {
      var s = x.toFixed(8).replace(/0+$/, "").replace(/\.$/, "");
      return "$" + s;
    }
    return "$" + x.toExponential(3);
  }

  function fmtRate(x) {
    return "$" + String(x);
  }

  // Highest tier whose minimum_prompt_tokens <= totalPrompt (catalog scope:
  // whole_request — the chosen tier prices the entire request).
  function selectTier(model, totalPrompt) {
    var chosen = model.tiers[0];
    for (var i = 1; i < model.tiers.length; i++) {
      if (model.tiers[i].min <= totalPrompt) chosen = model.tiers[i];
    }
    return chosen;
  }

  function estimate(model, fresh, cached, output) {
    var totalPrompt = fresh + cached;
    var tier = selectTier(model, totalPrompt);
    var cFresh = (fresh * tier.input) / 1e6;
    var cCached = (cached * tier.cached) / 1e6;
    var cOutput = (output * tier.output) / 1e6;
    var perRequest = cFresh + cCached + cOutput;
    return {
      totalPrompt: totalPrompt,
      tier: tier,
      fresh: cFresh,
      cached: cCached,
      output: cOutput,
      perRequest: perRequest,
      per1000: perRequest * 1000,
    };
  }

  // ---- state -------------------------------------------------------------
  var selected = []; // model ids, max 4
  var DEFAULT_SELECTED = ["claude-sonnet-5-5", "gpt-6-sol", "deepseek-v4.1-flash", "glm-5.3-flash"];
  selected = DEFAULT_SELECTED.filter(function (id) {
    return DATA.models.some(function (m) { return m.id === id; });
  });

  // ---- presets -----------------------------------------------------------
  function renderPresets() {
    DATA.scenarios.forEach(function (s) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "preset";
      btn.textContent = s.name;
      btn.setAttribute("aria-pressed", "false");
      btn.addEventListener("click", function () {
        freshInput.value = s.freshInput;
        cachedInput.value = s.cachedInput;
        outputTokens.value = s.output;
        update();
      });
      presetRow.appendChild(btn);
    });
  }

  function syncPresetPressed() {
    var fresh = toInt(freshInput.value);
    var cached = toInt(cachedInput.value);
    var out = toInt(outputTokens.value);
    var buttons = presetRow.querySelectorAll(".preset");
    DATA.scenarios.forEach(function (s, i) {
      var match =
        s.freshInput === fresh && s.cachedInput === cached && s.output === out;
      buttons[i].setAttribute("aria-pressed", match ? "true" : "false");
    });
  }

  // ---- model list --------------------------------------------------------
  function renderFamilyFilter() {
    var families = [];
    DATA.models.forEach(function (m) {
      if (families.indexOf(m.family) === -1) families.push(m.family);
    });
    families.sort();
    families.forEach(function (f) {
      var opt = document.createElement("option");
      opt.value = f;
      opt.textContent = f;
      familyFilter.appendChild(opt);
    });
  }

  function modelMatchesFilter(m) {
    var q = modelSearch.value.trim().toLowerCase();
    var fam = familyFilter.value;
    if (fam && m.family !== fam) return false;
    if (q && m.name.toLowerCase().indexOf(q) === -1) return false;
    return true;
  }

  function renderModelList() {
    modelList.textContent = "";
    DATA.models.forEach(function (m) {
      if (!modelMatchesFilter(m)) return;
      var label = document.createElement("label");
      label.className = "model-option";

      var cb = document.createElement("input");
      cb.type = "checkbox";
      cb.value = m.id;
      cb.checked = selected.indexOf(m.id) !== -1;
      cb.disabled =
        !cb.checked && selected.length >= MAX_MODELS;
      cb.addEventListener("change", function () {
        if (cb.checked) {
          if (selected.length >= MAX_MODELS) {
            cb.checked = false;
            announce("Maximum of " + MAX_MODELS + " models reached. Deselect one first.");
            return;
          }
          selected.push(m.id);
        } else {
          selected = selected.filter(function (id) { return id !== m.id; });
        }
        renderModelList();
        update();
      });

      var text = document.createElement("span");
      text.className = "model-option-text";
      var nameEl = document.createElement("span");
      nameEl.className = "model-name";
      nameEl.textContent = m.name;
      var meta = document.createElement("span");
      meta.className = "model-meta";
      meta.textContent =
        m.family +
        " · rates checked " +
        m.pricingCheckedAt +
        (m.contextTokens ? " · " + fmtInt(m.contextTokens) + " context" : "");
      text.appendChild(nameEl);
      text.appendChild(meta);

      label.appendChild(cb);
      label.appendChild(text);
      modelList.appendChild(label);
    });
    if (!modelList.children.length) {
      var none = document.createElement("p");
      none.className = "empty-note";
      none.textContent = "No models match the filter.";
      modelList.appendChild(none);
    }
  }

  var srStatus = document.createElement("p");
  srStatus.className = "visually-hidden";
  srStatus.setAttribute("role", "status");
  srStatus.setAttribute("aria-live", "polite");
  document.body.appendChild(srStatus);
  function announce(msg) {
    srStatus.textContent = msg;
  }

  // ---- results -----------------------------------------------------------
  function renderResults() {
    resultsEl.textContent = "";
    var fresh = toInt(freshInput.value);
    var cached = toInt(cachedInput.value);
    var out = toInt(outputTokens.value);

    if (!selected.length) {
      resultsEmpty.hidden = false;
      return;
    }
    resultsEmpty.hidden = true;

    var table = document.createElement("table");
    table.className = "results-table";
    var caption = document.createElement("caption");
    caption.textContent =
      "Estimated cost for " + fmtInt(fresh) + " fresh + " + fmtInt(cached) +
      " cached input and " + fmtInt(out) + " output tokens (illustrative, not a bill)";
    table.appendChild(caption);

    var thead = document.createElement("thead");
    thead.innerHTML =
      "<tr><th scope='col'>Model</th><th scope='col'>Tier (prompt threshold)</th>" +
      "<th scope='col'>Fresh input</th><th scope='col'>Cached input</th>" +
      "<th scope='col'>Output</th><th scope='col'>Per request</th>" +
      "<th scope='col'>Per 1,000 requests</th></tr>";
    table.appendChild(thead);

    var tbody = document.createElement("tbody");
    selected.forEach(function (id) {
      var m = DATA.models.filter(function (x) { return x.id === id; })[0];
      if (!m) return;
      var e = estimate(m, fresh, cached, out);
      var tr = document.createElement("tr");

      var th = document.createElement("th");
      th.scope = "row";
      var nameLink = document.createElement("a");
      nameLink.href = m.modelUrl;
      nameLink.rel = "noopener";
      nameLink.textContent = m.name;
      th.appendChild(nameLink);
      if (m.contextTokens && e.totalPrompt > m.contextTokens) {
        var warn = document.createElement("span");
        warn.className = "cell-warning";
        warn.textContent = "above catalog context (" + fmtInt(m.contextTokens) + ")";
        th.appendChild(warn);
      }
      tr.appendChild(th);

      [
        fmtInt(e.tier.min) + "+ tokens",
        fmtUSD(e.fresh) + "  (" + fmtInt(fresh) + " × " + fmtRate(e.tier.input) + "/M)",
        fmtUSD(e.cached) + "  (" + fmtInt(cached) + " × " + fmtRate(e.tier.cached) + "/M)",
        fmtUSD(e.output) + "  (" + fmtInt(out) + " × " + fmtRate(e.tier.output) + "/M)",
      ].forEach(function (txt) {
        var td = document.createElement("td");
        td.textContent = txt;
        tr.appendChild(td);
      });

      var strong = document.createElement("td");
      strong.className = "cost-strong";
      strong.textContent = fmtUSD(e.perRequest);
      tr.appendChild(strong);

      var per1000 = document.createElement("td");
      per1000.textContent = fmtUSD(e.per1000);
      tr.appendChild(per1000);

      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    resultsEl.appendChild(table);
  }

  // ---- top-level update ----------------------------------------------------
  function update() {
    var fresh = toInt(freshInput.value);
    var cached = toInt(cachedInput.value);
    var total = fresh + cached;

    totalPromptEl.textContent = fmtInt(total);
    cacheShareEl.textContent = total > 0
      ? fmtInt(cached) + " cached (" + Math.round((cached / total) * 100) + "% of prompt)"
      : "";

    // Soft warnings only — estimates still compute.
    var warnings = [];
    if (fresh === 0 && cached === 0) {
      warnings.push("Prompt is empty — set fresh or cached input tokens to model a request.");
    }
    var overContext = selected
      .map(function (id) {
        return DATA.models.filter(function (m) { return m.id === id; })[0];
      })
      .filter(function (m) {
        return m && m.contextTokens && total > m.contextTokens;
      });
    if (overContext.length) {
      warnings.push(
        "Total prompt exceeds the catalog context window of: " +
        overContext.map(function (m) { return m.name; }).join(", ") +
        ". The estimate still computes, but such a request may not fit in practice."
      );
    }
    inputWarning.hidden = warnings.length === 0;
    inputWarning.textContent = warnings.join(" ");

    syncPresetPressed();
    selectCount.textContent =
      "(" + selected.length + " of " + MAX_MODELS + " selected)";
    renderResults();
  }

  // ---- wiring --------------------------------------------------------------
  [freshInput, cachedInput, outputTokens].forEach(function (el) {
    el.addEventListener("input", update);
  });
  modelSearch.addEventListener("input", renderModelList);
  familyFilter.addEventListener("change", renderModelList);

  document.getElementById("data-date").textContent = DATA.meta.generatedAt;
  document.getElementById("data-sha").textContent = DATA.meta.sourceSha256.slice(0, 16) + "…";

  renderPresets();
  renderFamilyFilter();
  renderModelList();
  update();
})();
