#!/usr/bin/env node
/** npm run abrir-relatorio  → abre reports/ultimo-relatorio.html */
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

function abrirNoNavegador(arquivo) {
  const comandos = {
    win32: ['cmd', ['/c', 'start', '""', arquivo]],
    darwin: ['open', [arquivo]],
  };
  const [cmd, args] = comandos[process.platform] || ['xdg-open', [arquivo]];
  spawn(cmd, args, { detached: true, stdio: 'ignore' }).unref();
}

if (require.main === module) {
  const arquivo = path.resolve(__dirname, '..', process.argv[2] || 'reports/ultimo-relatorio.html');
  if (!fs.existsSync(arquivo)) {
    console.error(`Relatório não encontrado: ${arquivo}`);
    process.exit(1);
  }
  abrirNoNavegador(arquivo);
}

module.exports = { abrirNoNavegador };
