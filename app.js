(() => {
  // إعدادات الاتصال بالسيرفر (يمكن تعديلها حسب رابط سيرفرك الفعلي)
  const CONFIG = {
    // مثال: "wss://your-server-domain/ws" أو "" للعمل بالوضع المحلي الفوري حتى ربط السيرفر
    wsUrl: "",
    apiBaseUrl: ""
  };

  const state = {
    user: null,
    activeChatId: "general",
    contacts: [
      { id: "general", name: "الدردشة العامة", status: "غرفة مباشرة • نصوص وصور وفويس واتصال" },
      { id: "support", name: "الدعم والطلبات", status: "متاح للرد السريع" }
    ],
    messagesByChat: {
      general: [
        {
          id: "welcome-1",
          sender: "النظام",
          text: "أهلاً بك! اكتب رسالة، أو أرفق صورة، أو سجل فويس بالمايك، أو ابدأ اتصالاً صوتياً.",
          type: "text",
          time: nowTime(),
          outgoing: false
        }
      ],
      support: []
    },
    pendingImageDataUrl: null,
    pendingImageName: "",
    ws: null,
    mediaRecorder: null,
    audioChunks: [],
    recInterval: null,
    recSeconds: 0,
    peerConnection: null,
    localStream: null,
    callInterval: null,
    callSeconds: 0,
    isMuted: false
  };

  // عناصر الواجهة
  const el = {
    loginScreen: document.getElementById("loginScreen"),
    chatShell: document.getElementById("chatShell"),
    loginForm: document.getElementById("loginForm"),
    usernameInput: document.getElementById("usernameInput"),
    roomInput: document.getElementById("roomInput"),
    myAvatar: document.getElementById("myAvatar"),
    myNameDisplay: document.getElementById("myNameDisplay"),
    myRoomDisplay: document.getElementById("myRoomDisplay"),
    logoutBtn: document.getElementById("logoutBtn"),
    searchChatsInput: document.getElementById("searchChatsInput"),
    contactsList: document.getElementById("contactsList"),
    backToListBtn: document.getElementById("backToListBtn"),
    peerAvatar: document.getElementById("peerAvatar"),
    peerNameDisplay: document.getElementById("peerNameDisplay"),
    peerStatusDisplay: document.getElementById("peerStatusDisplay"),
    voiceCallBtn: document.getElementById("voiceCallBtn"),
    endCallBtn: document.getElementById("endCallBtn"),
    callBanner: document.getElementById("callBanner"),
    callStatusText: document.getElementById("callStatusText"),
    callTimerText: document.getElementById("callTimerText"),
    muteMicBtn: document.getElementById("muteMicBtn"),
    hangupInlineBtn: document.getElementById("hangupInlineBtn"),
    messagesFeed: document.getElementById("messagesFeed"),
    imageFileInput: document.getElementById("imageFileInput"),
    attachImageBtn: document.getElementById("attachImageBtn"),
    imagePreviewBar: document.getElementById("imagePreviewBar"),
    imagePreviewThumb: document.getElementById("imagePreviewThumb"),
    imagePreviewName: document.getElementById("imagePreviewName"),
    cancelImageBtn: document.getElementById("cancelImageBtn"),
    voiceRecorderBar: document.getElementById("voiceRecorderBar"),
    recDurationText: document.getElementById("recDurationText"),
    cancelVoiceBtn: document.getElementById("cancelVoiceBtn"),
    sendVoiceBtn: document.getElementById("sendVoiceBtn"),
    messageInput: document.getElementById("messageInput"),
    micRecordBtn: document.getElementById("micRecordBtn"),
    sendTextBtn: document.getElementById("sendTextBtn"),
    remoteAudio: document.getElementById("remoteAudio")
  };

  function nowTime() {
    const d = new Date();
    return d.toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" });
  }

  function formatDuration(sec) {
    const m = String(Math.floor(sec / 60)).padStart(2, "0");
    const s = String(sec % 60).padStart(2, "0");
    return `${m}:${s}`;
  }

  function initialChar(name) {
    return (name || "م").trim().charAt(0).toUpperCase();
  }

  // تسجيل الدخول وعرض صفحة الشات فوراً
  el.loginForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = el.usernameInput.value.trim();
    const room = el.roomInput.value.trim() || "general-room";
    if (!name) return;

    state.user = { name, room };
    el.myNameDisplay.textContent = name;
    el.myRoomDisplay.textContent = `غرفة: ${room}`;
    el.myAvatar.textContent = initialChar(name);

    el.loginScreen.classList.add("hidden");
    el.chatShell.classList.remove("hidden");
    document.body.classList.add("mobile-chat-open");

    renderContacts();
    renderActiveChatHeader();
    renderMessages();
    connectRealtimeServer();
  });

  el.logoutBtn.addEventListener("click", () => {
    endVoiceCall();
    if (state.ws) {
      state.ws.close();
      state.ws = null;
    }
    state.user = null;
    document.body.classList.remove("mobile-chat-open");
    el.chatShell.classList.add("hidden");
    el.loginScreen.classList.remove("hidden");
  });

  el.backToListBtn.addEventListener("click", () => {
    document.body.classList.remove("mobile-chat-open");
  });

  el.searchChatsInput.addEventListener("input", renderContacts);

  function renderContacts() {
    const q = (el.searchChatsInput.value || "").trim().toLowerCase();
    el.contactsList.innerHTML = "";

    const filtered = state.contacts.filter(
      (c) => c.name.toLowerCase().includes(q) || c.status.toLowerCase().includes(q)
    );

    filtered.forEach((contact) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `contact-item tactile ${contact.id === state.activeChatId ? "active" : ""}`;
      btn.innerHTML = `
        <div class="avatar-circle peer">${initialChar(contact.name)}</div>
        <div class="contact-info">
          <strong>${escapeHtml(contact.name)}</strong>
          <small>${escapeHtml(contact.status)}</small>
        </div>
      `;
      btn.addEventListener("click", () => {
        state.activeChatId = contact.id;
        renderContacts();
        renderActiveChatHeader();
        renderMessages();
        document.body.classList.add("mobile-chat-open");
      });
      el.contactsList.appendChild(btn);
    });
  }

  function renderActiveChatHeader() {
    const contact = state.contacts.find((c) => c.id === state.activeChatId) || state.contacts[0];
    el.peerNameDisplay.textContent = contact.name;
    el.peerStatusDisplay.textContent = contact.status;
    el.peerAvatar.textContent = initialChar(contact.name);
  }

  function renderMessages() {
    const list = state.messagesByChat[state.activeChatId] || [];
    el.messagesFeed.innerHTML = "";

    list.forEach((msg) => {
      const row = document.createElement("div");
      row.className = `msg-row ${msg.outgoing ? "outgoing" : "incoming"}`;

      let contentHtml = "";
      if (msg.type === "text") {
        contentHtml = `<div>${escapeHtml(msg.text)}</div>`;
      } else if (msg.type === "image") {
        contentHtml = `
          ${msg.text ? `<div>${escapeHtml(msg.text)}</div>` : ""}
          <img class="msg-image" src="${msg.mediaUrl}" alt="صورة مرسلة" />
        `;
      } else if (msg.type === "audio") {
        contentHtml = `
          <div>رسالة صوتية (${escapeHtml(msg.duration || "00:01")})</div>
          <audio class="msg-audio" controls src="${msg.mediaUrl}"></audio>
        `;
      }

      const bubble = document.createElement("div");
      bubble.className = "msg-bubble";
      bubble.innerHTML = `
        ${!msg.outgoing ? `<span class="msg-sender">${escapeHtml(msg.sender)}</span>` : ""}
        ${contentHtml}
      `;

      const meta = document.createElement("span");
      meta.className = "msg-meta";
      meta.textContent = msg.time;

      row.appendChild(bubble);
      row.appendChild(meta);
      el.messagesFeed.appendChild(row);
    });

    el.messagesFeed.scrollTop = el.messagesFeed.scrollHeight;
  }

  function pushMessage(msg) {
    const chatId = msg.chatId || state.activeChatId;
    if (!state.messagesByChat[chatId]) state.messagesByChat[chatId] = [];
    state.messagesByChat[chatId].push(msg);
    if (chatId === state.activeChatId) {
      renderMessages();
    }
  }

  // إرسال رسالة نصية أو صورة
  function sendCurrentMessage() {
    if (!state.user) return;
    const text = el.messageInput.value.trim();

    if (state.pendingImageDataUrl) {
      const msg = {
        id: String(Date.now()),
        chatId: state.activeChatId,
        sender: state.user.name,
        text,
        type: "image",
        mediaUrl: state.pendingImageDataUrl,
        time: nowTime(),
        outgoing: true
      };
      pushMessage(msg);
      emitSocketEvent({ type: "chat_message", payload: msg });
      clearPendingImage();
      el.messageInput.value = "";
      return;
    }

    if (!text) return;

    const msg = {
      id: String(Date.now()),
      chatId: state.activeChatId,
      sender: state.user.name,
      text,
      type: "text",
      time: nowTime(),
      outgoing: true
    };
    pushMessage(msg);
    emitSocketEvent({ type: "chat_message", payload: msg });
    el.messageInput.value = "";
  }

  el.sendTextBtn.addEventListener("click", sendCurrentMessage);
  el.messageInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      sendCurrentMessage();
    }
  });

  // إرفاق ومعاينة الصور
  el.attachImageBtn.addEventListener("click", () => el.imageFileInput.click());

  el.imageFileInput.addEventListener("change", () => {
    const file = el.imageFileInput.files && el.imageFileInput.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      state.pendingImageDataUrl = String(reader.result || "");
      state.pendingImageName = file.name;
      el.imagePreviewThumb.src = state.pendingImageDataUrl;
      el.imagePreviewName.textContent = file.name;
      el.imagePreviewBar.classList.remove("hidden");
    };
    reader.readAsDataURL(file);
  });

  function clearPendingImage() {
    state.pendingImageDataUrl = null;
    state.pendingImageName = "";
    el.imageFileInput.value = "";
    el.imagePreviewThumb.src = "";
    el.imagePreviewBar.classList.add("hidden");
  }

  el.cancelImageBtn.addEventListener("click", clearPendingImage);

  // تسجيل وإرسال الفويس (المايك) عبر MediaRecorder
  el.micRecordBtn.addEventListener("click", async () => {
    if (state.mediaRecorder && state.mediaRecorder.state === "recording") return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      state.audioChunks = [];
      state.mediaRecorder = new MediaRecorder(stream);

      state.mediaRecorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) state.audioChunks.push(ev.data);
      };

      state.mediaRecorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
      };

      state.mediaRecorder.start();
      state.recSeconds = 0;
      el.recDurationText.textContent = "00:00";
      el.voiceRecorderBar.classList.remove("hidden");

      state.recInterval = setInterval(() => {
        state.recSeconds += 1;
        el.recDurationText.textContent = formatDuration(state.recSeconds);
      }, 1000);
    } catch (err) {
      alert("تعذر الوصول للمايكروفون. تأكد من إعطاء صلاحية المايك للمتصفح.");
    }
  });

  function stopRecorderTimer() {
    if (state.recInterval) {
      clearInterval(state.recInterval);
      state.recInterval = null;
    }
    el.voiceRecorderBar.classList.add("hidden");
  }

  el.cancelVoiceBtn.addEventListener("click", () => {
    stopRecorderTimer();
    if (state.mediaRecorder && state.mediaRecorder.state === "recording") {
      state.mediaRecorder.onstop = () => {
        state.mediaRecorder.stream.getTracks().forEach((t) => t.stop());
      };
      state.mediaRecorder.stop();
    }
    state.audioChunks = [];
  });

  el.sendVoiceBtn.addEventListener("click", () => {
    if (!state.mediaRecorder || !state.user) return;
    const durationStr = formatDuration(state.recSeconds);
    stopRecorderTimer();

    state.mediaRecorder.onstop = () => {
      state.mediaRecorder.stream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(state.audioChunks, { type: "audio/webm" });
      const audioUrl = URL.createObjectURL(blob);

      const msg = {
        id: String(Date.now()),
        chatId: state.activeChatId,
        sender: state.user.name,
        type: "audio",
        mediaUrl: audioUrl,
        duration: durationStr,
        time: nowTime(),
        outgoing: true
      };
      pushMessage(msg);
      emitSocketEvent({ type: "chat_message", payload: msg });
      state.audioChunks = [];
    };

    if (state.mediaRecorder.state === "recording") {
      state.mediaRecorder.stop();
    }
  });

  // المكالمات الصوتية عبر WebRTC + إشارات السيرفر
  async function startVoiceCall() {
    try {
      state.localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      const pc = new RTCPeerConnection({
        iceServers: [{ urls: "stun:stun.l.google.com:19302" }]
      });

      state.localStream.getTracks().forEach((track) => pc.addTrack(track, state.localStream));

      pc.ontrack = (event) => {
        if (event.streams && event.streams[0]) {
          el.remoteAudio.srcObject = event.streams[0];
        }
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          emitSocketEvent({
            type: "webrtc_ice",
            chatId: state.activeChatId,
            candidate: event.candidate
          });
        }
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      emitSocketEvent({
        type: "webrtc_offer",
        chatId: state.activeChatId,
        sdp: offer,
        caller: state.user ? state.user.name : "مستخدم"
      });

      state.peerConnection = pc;
      state.isMuted = false;
      el.muteMicBtn.textContent = "كتم المايك";
      el.callStatusText.textContent = `اتصال صوتي نشط مع ${el.peerNameDisplay.textContent}`;
      el.callBanner.classList.remove("hidden");
      el.voiceCallBtn.classList.add("hidden");
      el.endCallBtn.classList.remove("hidden");

      state.callSeconds = 0;
      el.callTimerText.textContent = "00:00";
      state.callInterval = setInterval(() => {
        state.callSeconds += 1;
        el.callTimerText.textContent = formatDuration(state.callSeconds);
      }, 1000);
    } catch (err) {
      alert("تعذر بدء المكالمة الصوتية. تأكد من السماح باستخدام المايكروفون.");
    }
  }

  function endVoiceCall() {
    if (state.callInterval) {
      clearInterval(state.callInterval);
      state.callInterval = null;
    }
    if (state.peerConnection) {
      state.peerConnection.close();
      state.peerConnection = null;
    }
    if (state.localStream) {
      state.localStream.getTracks().forEach((t) => t.stop());
      state.localStream = null;
    }
    el.callBanner.classList.add("hidden");
    el.endCallBtn.classList.add("hidden");
    el.voiceCallBtn.classList.remove("hidden");
    emitSocketEvent({ type: "webrtc_hangup", chatId: state.activeChatId });
  }

  el.voiceCallBtn.addEventListener("click", startVoiceCall);
  el.endCallBtn.addEventListener("click", endVoiceCall);
  el.hangupInlineBtn.addEventListener("click", endVoiceCall);

  el.muteMicBtn.addEventListener("click", () => {
    if (!state.localStream) return;
    state.isMuted = !state.isMuted;
    state.localStream.getAudioTracks().forEach((t) => {
      t.enabled = !state.isMuted;
    });
    el.muteMicBtn.textContent = state.isMuted ? "فتح المايك" : "كتم المايك";
  });

  // الاتصال الفوري عبر WebSocket عند ضبط CONFIG.wsUrl
  function connectRealtimeServer() {
    if (!CONFIG.wsUrl || !state.user) return;
    try {
      const url = `${CONFIG.wsUrl}?user=${encodeURIComponent(state.user.name)}&room=${encodeURIComponent(state.user.room)}`;
      const ws = new WebSocket(url);

      ws.onmessage = async (event) => {
        let data;
        try {
          data = JSON.parse(event.data);
        } catch {
          return;
        }

        if (data.type === "chat_message" && data.payload) {
          if (data.payload.sender === state.user.name) return;
          pushMessage({ ...data.payload, outgoing: false });
        } else if (data.type === "webrtc_offer" && data.sdp) {
          if (!state.peerConnection) {
            state.localStream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const pc = new RTCPeerConnection({ iceServers: [{ urls: "stun:stun.l.google.com:19302" }] });
            state.localStream.getTracks().forEach((track) => pc.addTrack(track, state.localStream));
            pc.ontrack = (ev) => {
              if (ev.streams && ev.streams[0]) el.remoteAudio.srcObject = ev.streams[0];
            };
            pc.onicecandidate = (ev) => {
              if (ev.candidate) emitSocketEvent({ type: "webrtc_ice", candidate: ev.candidate });
            };
            await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            emitSocketEvent({ type: "webrtc_answer", sdp: answer });
            state.peerConnection = pc;
            el.callStatusText.textContent = `مكالمة واردة من ${data.caller || "مستخدم"}`;
            el.callBanner.classList.remove("hidden");
            el.voiceCallBtn.classList.add("hidden");
            el.endCallBtn.classList.remove("hidden");
          }
        } else if (data.type === "webrtc_answer" && data.sdp && state.peerConnection) {
          await state.peerConnection.setRemoteDescription(new RTCSessionDescription(data.sdp));
        } else if (data.type === "webrtc_ice" && data.candidate && state.peerConnection) {
          await state.peerConnection.addIceCandidate(new RTCIceCandidate(data.candidate));
        } else if (data.type === "webrtc_hangup") {
          endVoiceCall();
        }
      };

      state.ws = ws;
    } catch {
      // يستمر العمل بالوضع المحلي حتى يتم تشغيل السيرفر
    }
  }

  function emitSocketEvent(obj) {
    if (state.ws && state.ws.readyState === WebSocket.OPEN) {
      state.ws.send(JSON.stringify(obj));
    }
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }
})();
