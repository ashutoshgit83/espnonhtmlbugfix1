/**
 * Floating AI Chatbot Widget
 * Injects a floating chat bubble + expandable chat panel onto the Fiori Elements page
 */
sap.ui.define([], function () {
  "use strict";

  var _chatOpen = false;
  var _conversationHistory = [];
  var _isProcessing = false;

  function injectStyles() {
    var style = document.createElement("style");
    style.textContent = `
      #ai-chat-fab {
        position: fixed; bottom: 24px; right: 24px; z-index: 9999;
        width: 56px; height: 56px; border-radius: 50%;
        background: linear-gradient(135deg, #0070f2, #0054b8);
        color: #fff; border: none; cursor: pointer;
        box-shadow: 0 4px 12px rgba(0,112,242,0.4);
        font-size: 24px; display: flex; align-items: center; justify-content: center;
        transition: transform 0.2s, box-shadow 0.2s;
      }
      #ai-chat-fab:hover { transform: scale(1.1); box-shadow: 0 6px 20px rgba(0,112,242,0.5); }
      #ai-chat-fab.open { transform: rotate(45deg) scale(1.1); }

      #ai-chat-panel {
        position: fixed; bottom: 90px; right: 24px; z-index: 9998;
        width: 400px; height: 550px; max-height: 70vh;
        background: #fff; border-radius: 16px;
        box-shadow: 0 8px 32px rgba(0,0,0,0.15);
        display: none; flex-direction: column;
        overflow: hidden; animation: slideUp 0.3s ease;
      }
      #ai-chat-panel.open { display: flex; }

      @keyframes slideUp { from { opacity: 0; transform: translateY(20px); } to { opacity: 1; transform: translateY(0); } }

      .ai-chat-header {
        padding: 14px 16px; background: linear-gradient(135deg, #0070f2, #0054b8);
        color: #fff; font-weight: 600; font-size: 14px;
        display: flex; align-items: center; gap: 8px;
      }
      .ai-chat-header span { flex: 1; }
      .ai-chat-header button { background: none; border: none; color: #fff; cursor: pointer; font-size: 18px; opacity: 0.8; }
      .ai-chat-header button:hover { opacity: 1; }

      .ai-chat-messages {
        flex: 1; overflow-y: auto; padding: 12px;
        background: #f7f8fa; display: flex; flex-direction: column; gap: 8px;
      }

      .ai-msg {
        max-width: 85%; padding: 10px 14px; border-radius: 14px;
        font-size: 13px; line-height: 1.5; word-wrap: break-word;
        animation: fadeIn 0.2s ease;
      }
      .ai-msg-user { background: #0070f2; color: #fff; align-self: flex-end; border-bottom-right-radius: 4px; }
      .ai-msg-bot { background: #fff; color: #1d2d3e; align-self: flex-start; border: 1px solid #e8e8e8; border-bottom-left-radius: 4px; box-shadow: 0 1px 2px rgba(0,0,0,0.05); }
      .ai-msg-success { background: #d4edda; color: #155724; align-self: center; text-align: center; font-weight: 600; }
      .ai-msg-bot strong { color: #0070f2; }

      @keyframes fadeIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: translateY(0); } }

      .ai-chat-typing { display: flex; gap: 4px; padding: 8px 14px; align-self: flex-start; }
      .ai-chat-typing span { width: 6px; height: 6px; background: #0070f2; border-radius: 50%; animation: bounce 1.4s infinite; }
      .ai-chat-typing span:nth-child(2) { animation-delay: 0.2s; }
      .ai-chat-typing span:nth-child(3) { animation-delay: 0.4s; }
      @keyframes bounce { 0%,80%,100% { transform: scale(0); } 40% { transform: scale(1); } }

      .ai-chat-input-area {
        display: flex; padding: 10px 12px; border-top: 1px solid #eee; gap: 8px; background: #fff;
      }
      .ai-chat-input-area input {
        flex: 1; padding: 10px 14px; border: 1.5px solid #e0e0e0;
        border-radius: 20px; font-size: 13px; outline: none; transition: border 0.2s;
      }
      .ai-chat-input-area input:focus { border-color: #0070f2; }
      .ai-chat-input-area button {
        padding: 8px 16px; background: #0070f2; color: #fff; border: none;
        border-radius: 20px; font-size: 13px; cursor: pointer; font-weight: 600;
      }
      .ai-chat-input-area button:disabled { background: #ccc; cursor: not-allowed; }

      .ai-quick-btns { display: flex; gap: 6px; padding: 8px 12px; flex-wrap: wrap; background: #fff; border-top: 1px solid #f0f0f0; }
      .ai-quick-btn {
        padding: 5px 12px; border: 1px solid #0070f2; color: #0070f2; background: #fff;
        border-radius: 14px; cursor: pointer; font-size: 11px; transition: all 0.2s;
      }
      .ai-quick-btn:hover { background: #0070f2; color: #fff; }

      .ai-confirm-btns { display: flex; gap: 6px; justify-content: center; padding: 4px 0; }
      .ai-confirm-btn { padding: 6px 14px; border: none; border-radius: 14px; cursor: pointer; font-size: 12px; font-weight: 600; }
      .ai-confirm-yes { background: #2B7D2B; color: #fff; }
      .ai-confirm-no { background: #BB0000; color: #fff; }
      .ai-confirm-edit { background: #fff; color: #0070f2; border: 1px solid #0070f2 !important; }

      .ai-field-pills { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; }
      .ai-pill { padding: 2px 8px; border-radius: 10px; font-size: 10px; background: #e8f4fd; color: #0070f2; }
      .ai-pill-missing { background: #fff3cd; color: #856404; }
    `;
    document.head.appendChild(style);
  }

  function injectHTML() {
    // Floating Action Button
    var fab = document.createElement("button");
    fab.id = "ai-chat-fab";
    fab.innerHTML = "🤖";
    fab.title = "AI Cost Booking Assistant";
    fab.onclick = toggleChat;
    document.body.appendChild(fab);

    // Chat Panel
    var panel = document.createElement("div");
    panel.id = "ai-chat-panel";
    panel.innerHTML = `
      <div class="ai-chat-header">
        <span>🤖 AI Cost Booking Assistant</span>
        <button onclick="document.getElementById('ai-chat-panel').classList.remove('open');document.getElementById('ai-chat-fab').classList.remove('open')" title="Minimize">−</button>
      </div>
      <div class="ai-chat-messages" id="aiChatMessages"></div>
      <div class="ai-quick-btns" id="aiQuickBtns">
        <button class="ai-quick-btn" onclick="window.__aiChat.sendQuick('Book a new cost entry')">📝 New Booking</button>
        <button class="ai-quick-btn" onclick="window.__aiChat.sendQuick('What info do you need?')">❓ Help</button>
      </div>
      <div class="ai-chat-input-area">
        <input type="text" id="aiChatInput" placeholder="Describe your cost booking..."
               onkeydown="if(event.key==='Enter')window.__aiChat.send()">
        <button id="aiSendBtn" onclick="window.__aiChat.send()">Send</button>
      </div>
    `;
    document.body.appendChild(panel);

    // Add welcome message
    addBotMsg("👋 Hi! Tell me about the cost booking you'd like to create.\n\nExample: *\"Book Rahul from TAF3 under Ashutosh, April, rate 45000, Tech Mahindra, euro rate 89.5\"*");
  }

  function toggleChat() {
    _chatOpen = !_chatOpen;
    document.getElementById("ai-chat-panel").classList.toggle("open", _chatOpen);
    document.getElementById("ai-chat-fab").classList.toggle("open", _chatOpen);
    if (_chatOpen) document.getElementById("aiChatInput").focus();
  }

  function addUserMsg(text) {
    var el = document.createElement("div");
    el.className = "ai-msg ai-msg-user";
    el.textContent = text;
    var container = document.getElementById("aiChatMessages");
    container.appendChild(el);
    container.scrollTop = container.scrollHeight;
  }

  function addBotMsg(text) {
    var el = document.createElement("div");
    el.className = "ai-msg ai-msg-bot";
    el.innerHTML = formatMd(text);
    var container = document.getElementById("aiChatMessages");
    container.appendChild(el);
    container.scrollTop = container.scrollHeight;
  }

  function addSuccessMsg(text) {
    var el = document.createElement("div");
    el.className = "ai-msg ai-msg-success";
    el.innerHTML = formatMd(text);
    var container = document.getElementById("aiChatMessages");
    container.appendChild(el);
    container.scrollTop = container.scrollHeight;
  }

  function showConfirmBtns() {
    var el = document.createElement("div");
    el.className = "ai-confirm-btns";
    el.innerHTML = '<button class="ai-confirm-btn ai-confirm-yes" onclick="window.__aiChat.sendQuick(\'Yes, confirm\')">✅ Confirm</button>' +
                   '<button class="ai-confirm-btn ai-confirm-no" onclick="window.__aiChat.sendQuick(\'Cancel\')">❌ Cancel</button>' +
                   '<button class="ai-confirm-btn ai-confirm-edit" onclick="window.__aiChat.sendQuick(\'Let me change something\')">✏️ Edit</button>';
    var container = document.getElementById("aiChatMessages");
    container.appendChild(el);
    container.scrollTop = container.scrollHeight;
  }

  function showTyping() {
    var el = document.createElement("div");
    el.className = "ai-chat-typing";
    el.id = "aiTyping";
    el.innerHTML = "<span></span><span></span><span></span>";
    var container = document.getElementById("aiChatMessages");
    container.appendChild(el);
    container.scrollTop = container.scrollHeight;
  }

  function hideTyping() {
    var el = document.getElementById("aiTyping");
    if (el) el.remove();
  }

  function formatMd(text) {
    if (!text) return "";
    return text
      .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.*?)\*/g, "<em>$1</em>")
      .replace(/\n/g, "<br>");
  }

  function sendMessage() {
    var input = document.getElementById("aiChatInput");
    var text = input.value.trim();
    if (!text || _isProcessing) return;

    document.getElementById("aiQuickBtns").style.display = "none";
    addUserMsg(text);
    input.value = "";
    _isProcessing = true;
    document.getElementById("aiSendBtn").disabled = true;
    showTyping();

    _conversationHistory.push({ role: "user", content: text });

    fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: text, history: _conversationHistory })
    })
    .then(function (r) { return r.json(); })
    .then(function (data) {
      hideTyping();
      _isProcessing = false;
      document.getElementById("aiSendBtn").disabled = false;

      if (data.error) {
        addBotMsg("⚠️ " + data.error);
        return;
      }

      _conversationHistory.push({ role: "assistant", content: JSON.stringify(data) });
      addBotMsg(data.message);

      if (data.status === "ready") showConfirmBtns();

      if (data.status === "done") {
        addSuccessMsg("🎉 Booking saved! Refreshing list...");
        _conversationHistory = [];
        document.getElementById("aiQuickBtns").style.display = "flex";
        // Refresh the Fiori Elements table
        setTimeout(function () {
          try {
            var oModel = sap.ui.getCore().getComponent("container-esp.costbooking.rap")
              || sap.ui.getCore().getComponent("container-esp.costbooking.costbookingapp");
            if (oModel) oModel.getModel().refresh();
          } catch(e) {}
          // Fallback: reload page
          // window.location.reload();
        }, 1500);
      }

      if (data.status === "cancelled") {
        _conversationHistory = [];
        document.getElementById("aiQuickBtns").style.display = "flex";
      }
    })
    .catch(function (err) {
      hideTyping();
      _isProcessing = false;
      document.getElementById("aiSendBtn").disabled = false;
      addBotMsg("❌ " + err.message);
    });
  }

  // Public API
  window.__aiChat = {
    send: sendMessage,
    sendQuick: function (text) {
      document.getElementById("aiChatInput").value = text;
      sendMessage();
    }
  };

  // Initialize on load
  function init() {
    injectStyles();
    injectHTML();
  }

  return { init: init };
});
