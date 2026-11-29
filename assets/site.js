(function () {
  var CAL = "https://calendar.app.google/Ambc848f9N7fUHzFA";

  var toggle = document.querySelector(".nav-toggle");
  var nav = document.querySelector(".nav");
  if (toggle && nav) {
    toggle.addEventListener("click", function () {
      var open = nav.classList.toggle("is-open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      toggle.textContent = open ? "Close" : "Menu";
    });
  }

  var form = document.getElementById("quote-form");
  if (form) {
    var error = document.getElementById("quote-error");
    var thanks = document.getElementById("quote-thanks");
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var data = new FormData(form);
      var email = String(data.get("email") || "").trim();
      var company = String(data.get("company") || "").trim();
      var side = String(data.get("side") || "");
      var message = validateQuote(email, company, side);
      if (message) {
        error.textContent = message;
        return;
      }
      error.textContent = "";
      try {
        sessionStorage.setItem("roya-quote", JSON.stringify({
          email: email,
          company: company,
          side: side
        }));
      } catch (err) {
        /* Storage can be blocked. The calendar still opens. */
      }
      form.hidden = true;
      thanks.hidden = false;
      var mail = thanks.querySelector("[data-email]");
      if (mail) mail.textContent = email;
      var book = thanks.querySelector("a");
      if (book) book.focus();
    });
  }

  if (document.body.dataset.chat === "on") mountChat();

  function validateQuote(email, company, side) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Enter a work email.";
    var domain = email.split("@")[1].toLowerCase();
    var free = ["gmail.com", "googlemail.com", "yahoo.com", "hotmail.com", "outlook.com", "live.com", "icloud.com", "aol.com", "proton.me", "protonmail.com", "gmx.com", "mail.com"];
    if (free.indexOf(domain) !== -1) return "Use your work email.";
    if (!company) return "Add your company.";
    if (side !== "licensee" && side !== "licensor") return "Tell us whether you are a licensee or a licensor.";
    return "";
  }

  function mountChat() {
    var root = document.createElement("div");
    root.className = "chat";
    root.innerHTML =
      '<div class="chat-panel" id="chat-panel" hidden role="dialog" aria-label="Roya chat">' +
        '<div class="chat-head"><div><strong>Roya</strong><span>Product, security, and a time with Vlad</span></div>' +
        '<button class="chat-close" type="button">Close</button></div>' +
        '<div class="chat-log" role="log" aria-live="polite"></div>' +
        '<div class="chat-suggestions"></div>' +
        '<form class="chat-form"><label class="sr-only" for="chat-input">Your question</label>' +
        '<input id="chat-input" name="message" autocomplete="off" placeholder="Ask a question">' +
        '<button type="submit">Send</button></form>' +
        '<div class="chat-book-wrap"><a class="btn chat-book" href="' + CAL + '">Book a time with Vlad</a></div>' +
      '</div>' +
      '<button class="chat-launcher" type="button" aria-expanded="false" aria-controls="chat-panel">' +
        '<span class="sr-only">Open chat</span>' +
        '<svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><path fill="currentColor" d="M4 4.5h14a1 1 0 0 1 1 1v8.2a1 1 0 0 1-1 1H9.2L5 18.2v-3.5H4a1 1 0 0 1-1-1V5.5a1 1 0 0 1 1-1Z"/></svg>' +
      '</button>';
    document.body.appendChild(root);

    var panel = root.querySelector(".chat-panel");
    var launcher = root.querySelector(".chat-launcher");
    var log = root.querySelector(".chat-log");
    var suggestions = root.querySelector(".chat-suggestions");
    var chatForm = root.querySelector(".chat-form");
    var input = root.querySelector("#chat-input");
    var side = "";

    function setOpen(open) {
      panel.hidden = !open;
      launcher.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) input.focus();
    }

    launcher.addEventListener("click", function () { setOpen(panel.hidden); });
    root.querySelector(".chat-close").addEventListener("click", function () { setOpen(false); launcher.focus(); });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && !panel.hidden) setOpen(false);
    });

    function add(text, who, html) {
      var bubble = document.createElement("div");
      bubble.className = "bubble bubble-" + who;
      if (html) bubble.innerHTML = html;
      else bubble.textContent = text;
      log.appendChild(bubble);
      log.scrollTop = log.scrollHeight;
    }

    function suggest(items) {
      suggestions.innerHTML = "";
      items.forEach(function (item) {
        var button = document.createElement("button");
        button.type = "button";
        button.className = "suggest";
        button.textContent = item.label;
        button.addEventListener("click", function () { item.onClick(); });
        suggestions.appendChild(button);
      });
    }

    function licenseeSuggestions() {
      suggest([
        { label: "Who submits reports?", onClick: function () { ask("Who submits the reports?"); } },
        { label: "What is the pilot?", onClick: function () { ask("What is the pilot?"); } },
        { label: "Is our data safe?", onClick: function () { ask("Is our data safe?"); } },
        { label: "Book a demo", onClick: book }
      ]);
    }

    function licensorSuggestions() {
      suggest([
        { label: "Will licensees use it?", onClick: function () { ask("Will our licensees use it?"); } },
        { label: "Are the numbers right?", onClick: function () { ask("How do we know the numbers are right?"); } },
        { label: "Is our data safe?", onClick: function () { ask("Is our data safe?"); } },
        { label: "Book a demo", onClick: book }
      ]);
    }

    function choose(next) {
      side = next;
      add(next === "licensee" ? "Licensee" : "Licensor", "user");
      if (next === "licensee") {
        add("Roya builds each royalty report from your sales data, in that licensor's format, and flags issues before you file. You approve. Roya can submit through the portal after that. Start for free with one license.", "bot");
        licenseeSuggestions();
      } else {
        add("Reports arrive checked against the agreement. You see what sold, what is owed, and which minimums are at risk, before the period is over.", "bot");
        licensorSuggestions();
      }
    }

    function book() {
      add("Book a demo", "user");
      add("Pick a time with Vlad. The calendar will ask for your name and email.", "bot",
        'Pick a time with Vlad. The calendar will ask for your name and email. <a href="' + CAL + '">Open Vlad\'s calendar</a>.');
    }

    function ask(text) {
      add(text, "user");
      add(reply(text), "bot");
    }

    chatForm.addEventListener("submit", function (event) {
      event.preventDefault();
      var text = input.value.trim();
      if (!text) return;
      input.value = "";
      ask(text);
    });

    add("I can help with how Roya works for licensees and licensors, security, and booking a time with Vlad. Are you looking at Roya as a licensee or as a licensor?", "bot");
    suggest([
      { label: "Licensee", onClick: function () { choose("licensee"); } },
      { label: "Licensor", onClick: function () { choose("licensor"); } }
    ]);

    function reply(raw) {
      var text = raw.toLowerCase();
      if (/price|pricing|cost|discount|how much|\$|quote|band|floor/.test(text)) {
        return "There is no public price list. Licensee pricing is an annual platform fee based on licensed sales, not on agreement or licensor counts. Licensor programs are quoted separately. I can't quote a number here. Leave your email on the Pricing page or book a time with Vlad.";
      }
      if (/payment|implementation fee|setup fee|when do we pay|invoice us/.test(text)) {
        return "Payment timing and implementation fees are not published here. You can start for free with one license. Vlad covers the commercial terms on a call.";
      }
      if (/customer|logo|who else|reference|disney|paramount|warner|peanuts|nfl|mlb|nba|clc/.test(text)) {
        return "Roya does not publish customer names. The case cards describe the work for a small, medium, and large portfolio. The licensor names on the site identify report formats only. Roya is not affiliated with or endorsed by those licensors.";
      }
      if (/audit/.test(text) && /fewer|replace|end |no more|instead of/.test(text)) {
        return "Roya reduces compliance and audit risk by checking work against the agreement before it is submitted. It does not replace an audit. When a letter comes, the workpapers are already in the product: every number tied to the clause and the sales behind it.";
      }
      if (/who submits|approval|portal|file the/.test(text)) {
        return "You do. Roya prepares the report in the licensor's format and flags issues. Your team reviews and approves. Roya can submit through the licensor's portal once you approve, but approval stays with you.";
      }
      if (/pilot|underpaid|underpaid|one license|already filed|difference/.test(text)) {
        return "Start for free with one license. Send one license, the report you filed, and the sales behind it. Roya rebuilds the report without seeing yours. You walk through every difference, line by line. What you do with those differences is your decision. The point is to see your audit risk clearly, not to file a correction on your behalf.";
      }
      if (/safe|security|soc|encrypt|train|isolated|privacy/.test(text)) {
        return "Each workspace is isolated, data is encrypted in transit and at rest, and customer data is not used to train models. Roya maintains SOC 2 Type II. See the Security page, where the exact public wording is marked for review.";
      }
      if (/connect|erp|csv|integration|shopify|netsuite|sap|quickbooks|mcp/.test(text)) {
        return "You can start with the sales files you already export. Direct connections to ERPs and other systems are available or rolling out, depending on the system. Channel and territory alerts that depend on a live ERP connection are called out as such. An MCP server is on the roadmap, not a current feature.";
      }
      if (/whose side|auditor|counsel|dispute/.test(text)) {
        return "Roya is software your team runs, not an auditor and not counsel. It applies the terms in the agreement you provide to the sales data you provide, and it keeps a trail of that work. It does not take a side in a dispute.";
      }
      if (/what is roya|who are you|what do you do|what are you/.test(text)) {
        return "Roya is AI-native, agentic software for licensing compliance. It prepares royalty reports from sales data, checks them against the agreement, and keeps a trail from each number to the clause and the sales behind it. The founders get you live and stay with you for onboarding and support.";
      }
      if (/licensees use|will they report|adoption/.test(text)) {
        return "Licensees can submit your existing template, and Roya will check it against the agreement, or they can upload sales data and have Roya build the report. Reminders and a clear view of what is due are part of the product.";
      }
      if (/numbers|accurate|trace|right/.test(text)) {
        return "Roya reads the agreement you provide and applies the terms. When a licensee reports from sales data, each number traces to a clause and to sales lines. Every step is logged.";
      }
      if (/process change|chase|onboarding/.test(text)) {
        return "Reports should arrive already checked against the agreement, so your team spends less time chasing and fixing them. Your team still owns approvals, exceptions, and relationships. The Roya team handles onboarding and support. The platform does the checking.";
      }
      if (/under-report|underreport|catch every|missed sale/.test(text)) {
        return "When a report is built from the sales lines the licensee sends, figures are not retyped into a blank template along the way. A direct connection, where one exists, reduces that gap further. Roya reduces compliance and audit risk. It does not claim to catch every sale a licensee never recorded, and it does not replace an audit.";
      }
      if (/complex|tier|amendment|minimum|guarantee/.test(text)) {
        return "Yes. Tiered and per-SKU rates, rebates, amendments, and side letters are captured. Anything unusual is settled with your team before the first report. Minimums, advances, and expirations can be flagged early.";
      }
      if (/book|calendar|demo with vlad|talk to vlad/.test(text)) {
        return "Pick a time with Vlad. The calendar will ask for your name and email. Use the booking link at the bottom of this chat.";
      }
      if (/how fast|get started|24 hour|onboard|workspace/.test(text)) {
        return side === "licensor"
          ? "Start with one agreement and your current royalty report template. A live workspace can be up in 24 hours."
          : "24 hours to a live workspace, starting from one agreement or one license. You can start for free with one license.";
      }
      if (/\blicensor\b/.test(text) && !side) {
        side = "licensor";
        licensorSuggestions();
        return "Reports arrive checked against the agreement. You see what sold, what is owed, and which minimums are at risk, before the period is over. If you want to walk through your program, you can pick a time on Vlad's calendar.";
      }
      if (/\blicensee\b/.test(text) && !side) {
        side = "licensee";
        licenseeSuggestions();
        return "Roya builds each royalty report from your sales data, in that licensor's format, and flags issues before you file. You approve. Roya can submit through the portal after that. Start for free with one license. If you want to walk through your program, you can pick a time on Vlad's calendar.";
      }
      return "I don't want to guess on that. You can read the FAQs, or pick a time with Vlad and walk through your program directly.";
    }
  }
})();
