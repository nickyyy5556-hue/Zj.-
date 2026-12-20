const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.static('public'));

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

const waiting = {
  exam: [],
  football: [],
  confession: []
};

let activeUsers = 0;

function tryMatch(room) {
  const queue = waiting[room];
  if (queue.length < 2) return;

  const user1 = queue.shift();
  const user2 = queue.shift();

  user1.socket.partner = user2.socket;
  user2.socket.partner = user1.socket;

  user1.socket.emit('matched', { room });
  user2.socket.emit('matched', { room });
}

io.on('connection', (socket) => {
  activeUsers++;
  io.emit('activeUsers', activeUsers);

  socket.on('join', (data) => {
    const room = data.room;
    if (!waiting[room]) return;

    waiting[room] = waiting[room].filter(u => u.id !== socket.id);
    waiting[room].push({ id: socket.id, socket });

    socket.room = room;
    socket.emit('waiting');
    tryMatch(room);
  });

  socket.on('message', (msg) => {
    if (socket.partner) socket.partner.emit('message', msg);
  });

  socket.on('typing', () => {
    if (socket.partner) socket.partner.emit('typing');
  });

  socket.on('stopTyping', () => {
    if (socket.partner) socket.partner.emit('stopTyping');
  });

  socket.on('skip', () => {
    if (socket.partner) {
      socket.partner.emit('partnerLeft');
      socket.partner.partner = null;
      socket.partner = null;
    }
    if (socket.room && !waiting[socket.room].find(u => u.id === socket.id)) {
      waiting[socket.room].push({ id: socket.id, socket });
    }
    socket.emit('waiting');
    tryMatch(socket.room);
  });

  socket.on('disconnect', () => {
    activeUsers--;
    io.emit('activeUsers', activeUsers);

    if (socket.room) {
      waiting[socket.room] = waiting[socket.room].filter(u => u.id !== socket.id);
    }
    if (socket.partner) {
      socket.partner.emit('partnerLeft');
      socket.partner.partner = null;
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log('Zj running on port', PORT));
