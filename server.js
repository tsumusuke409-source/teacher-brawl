// 教師大乱闘 - ローカル配信用サーバー(静的ファイルを配るだけ)
// ゲームはすべてブラウザ内で完結(CPU対戦・オフライン)。
// スマホ実機で試すとき用にローカルIPを表示する。
const express = require('express');
const os = require('os');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 5270;

app.use(express.static(path.join(__dirname, 'public')));

function getLocalIPs() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) ips.push(net.address);
    }
  }
  return ips;
}

app.listen(PORT, '0.0.0.0', () => {
  console.log('==============================================');
  console.log('  教師大乱闘 起動したで!');
  console.log('  このPCで遊ぶ:        http://localhost:' + PORT);
  const ips = getLocalIPs();
  if (ips.length) {
    console.log('  同じWi-Fiのスマホから:');
    ips.forEach((ip) => console.log('     http://' + ip + ':' + PORT));
  }
  console.log('==============================================');
});
