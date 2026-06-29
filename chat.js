let socket;

window.addEventListener('DOMContentLoaded', () => {
    // Only init chat if user is logged in
    const userJson = localStorage.getItem('currentUser');
    if (!userJson) return;
    
    const user = JSON.parse(userJson);
    initSocket(user);
});

function initSocket(user) {
    socket = io();
    
    socket.on('connect', () => {
        console.log('Connected to Chat Server');
    });

    socket.on('load_messages', (messages) => {
        const chatBody = document.getElementById('chat-messages');
        chatBody.innerHTML = ''; // clear
        messages.forEach(msg => {
            appendMessage(msg, user.username);
        });
        scrollToBottom();
    });

    socket.on('receive_message', (msg) => {
        appendMessage(msg, user.username);
        scrollToBottom();
        // Play small notification sound (optional)
        // new Audio('notify.mp3').play();
    });
}

function toggleChat() {
    const chatBox = document.getElementById('chat-box');
    chatBox.classList.toggle('open');
    if (chatBox.classList.contains('open')) {
        scrollToBottom();
    }
}

function appendMessage(msg, currentUsername) {
    const chatBody = document.getElementById('chat-messages');
    const isMe = msg.sender === currentUsername;
    const msgDiv = document.createElement('div');
    msgDiv.classList.add('chat-msg');
    msgDiv.classList.add(isMe ? 'sent' : 'received');
    
    msgDiv.innerHTML = `
        <div style="font-size:0.75rem; opacity:0.8; margin-bottom:2px;">
            ${isMe ? 'You' : msg.sender} • ${new Date(msg.created_at).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
        </div>
        <div>${msg.text}</div>
    `;
    
    chatBody.appendChild(msgDiv);
}

function sendMessage() {
    const input = document.getElementById('chat-input');
    const text = input.value.trim();
    if (!text) return;

    const userJson = localStorage.getItem('currentUser');
    if (!userJson) return alert('Session expired');
    const user = JSON.parse(userJson);

    socket.emit('send_message', { text, sender: user.username });
    input.value = '';
}

function handleChatKeyPress(e) {
    if (e.key === 'Enter') {
        sendMessage();
    }
}

function scrollToBottom() {
    const chatBody = document.getElementById('chat-messages');
    chatBody.scrollTop = chatBody.scrollHeight;
}
