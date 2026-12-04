# Control S Hub — fontes publicadas em 03/12/2026

Snapshot dos módulos publicados de administração, Business Intelligence, cadastro de produtos (PIM), cotação de frete, frota e logística, incluindo backend, frontend, migrações, recursos, integrações, documentação e scripts de implantação.

As fontes de aplicação foram copiadas da instalação publicada. Os arquivos da correção de cobertura dos pedidos do Workflow foram comparados com o pacote validado. A compilação completa passou com `npm ci --ignore-scripts --no-audit --no-fund` e `npm run build`.

Credenciais de scripts auxiliares foram substituídas por leitura de `BANCO_URL`/`DATABASE_URL` ou `PGPASSWORD`. Configure essas variáveis antes de executar os scripts. Arquivos `.env` locais, certificados privados, backups, bancos, logs, capturas de teste e dados operacionais não integram este snapshot.

Este commit registra as fontes; não executa migrações, integrações ou publicação no servidor.
