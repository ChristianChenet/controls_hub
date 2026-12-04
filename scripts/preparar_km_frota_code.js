function asNumber(value, fallback = 0) {
  if (value === undefined || value === null || value === '') return fallback;
  const number = Number(String(value).replace(',', '.'));
  return Number.isFinite(number) ? number : fallback;
}

function sqlInt(value, required = false, field = '') {
  if (value === undefined || value === null || value === '') {
    if (required) throw new Error('Campo obrigatorio ausente: ' + field);
    return 'NULL';
  }
  const number = Number(String(value).replace(',', '.'));
  if (!Number.isFinite(number)) {
    if (required) throw new Error('Campo obrigatorio invalido: ' + field + ' = ' + value);
    return 'NULL';
  }
  return String(Math.trunc(number));
}

function sqlNumber(value, fallback = 0) {
  return String(asNumber(value, fallback)).replace(',', '.');
}

function cleanSqlText(value) {
  return String(value ?? '')
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ')
    .replace(/'/g, "''")
    .trim();
}

function sqlText(value, max = 4000) {
  const text = cleanSqlText(value).slice(0, max);
  return text ? "'" + text + "'" : 'NULL';
}

function sqlDate(value, field) {
  if (!value) throw new Error('Data obrigatoria ausente: ' + field);
  const text = String(value).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) throw new Error('Data invalida: ' + field + ' = ' + value);
  return "CAST('" + text + "' AS DATE)";
}

function sqlTime(value, field) {
  if (!value) throw new Error('Hora obrigatoria ausente: ' + field);
  const text = String(value);
  const match = text.match(/(\d{2}:\d{2})(?::\d{2})?/);
  if (!match) throw new Error('Hora invalida: ' + field + ' = ' + value);
  return "CAST('" + match[0] + "' AS TIME)";
}

function pessoaValues(turno) {
  const pessoas = [turno.MOTORISTA, turno.AJUDANTE, turno.AJUDANTE2]
    .map((valor) => sqlInt(valor))
    .filter((valor, indice, lista) => valor !== 'NULL' && lista.indexOf(valor) === indice);
  if (!pessoas.length) throw new Error('Motorista obrigatorio ausente no apontamento ' + turno.APONTAMENTO_ID);
  return pessoas.map((pessoa) => '(' + pessoa + ')').join(',\n      ');
}

function blocoPercurso(turno) {
  const observacao = [
    'TURNO: ' + turno.TURNO,
    turno.OBSERVACAO || ''
  ].filter(Boolean).join('\r\n');

  return `
  SET @PERCURSO = NULL;
  SELECT @PERCURSO = ISNULL(MAX(PERCURSO), 0) + 1
  FROM DBO.FRPERCURSO WITH (TABLOCKX, HOLDLOCK);

  INSERT INTO DBO.FRPERCURSO (
    PERCURSO,
    VEICULO,
    DATASAIDA,
    HORASAIDA,
    DATARETORNO,
    HORARETORNO,
    SOLICITANTE,
    MOTIVO,
    ORIGEM,
    DESTINO,
    MOTORISTA,
    MEDICAOSAIDA,
    MEDICAORETORNO,
    OBSERVACAO,
    USUARIOINCLUSAO,
    DATAHORAINCLUSAO,
    USUARIOALTERACAO,
    DATAHORAALTERACAO,
    AJUDANTE,
    AJUDANTE2,
    EMPRESA,
    FILIAL
  )
  VALUES (
    @PERCURSO,
    ${sqlInt(turno.VEICULO, true, 'VEICULO')},
    ${sqlDate(turno.DATASAIDA, 'DATASAIDA')},
    ${sqlTime(turno.HORASAIDA, 'HORASAIDA')},
    ${sqlDate(turno.DATARETORNO, 'DATARETORNO')},
    ${sqlTime(turno.HORARETORNO, 'HORARETORNO')},
    ${sqlText(turno.SOLICITANTE, 120)},
    ${sqlText(turno.MOTIVO, 120)},
    ${sqlInt(turno.ORIGEM, true, 'ORIGEM')},
    ${sqlInt(turno.DESTINO, true, 'DESTINO')},
    ${sqlInt(turno.MOTORISTA, true, 'MOTORISTA')},
    ${sqlNumber(turno.MEDICAOSAIDA)},
    ${sqlNumber(turno.MEDICAORETORNO)},
    ${sqlText(observacao, 4000)},
    @USUARIO,
    @AGORA,
    @USUARIO,
    @AGORA,
    ${sqlInt(turno.AJUDANTE)},
    ${sqlInt(turno.AJUDANTE2)},
    ${sqlInt(turno.EMPRESA, true, 'EMPRESA')},
    ${sqlInt(turno.FILIAL, true, 'FILIAL')}
  );

  INSERT INTO DBO.FRPERCURSOMOTORISTA (
    PERCURSO,
    PESSOA,
    USUARIOINCLUSAO,
    DATAHORAINCLUSAO,
    USUARIOALTERACAO,
    DATAHORAALTERACAO
  )
  SELECT
    @PERCURSO,
    P.PESSOA,
    @USUARIO,
    @AGORA,
    @USUARIO,
    @AGORA
  FROM (
    VALUES
      ${pessoaValues(turno)}
  ) AS P (PESSOA);

  INSERT INTO @PERCURSOS (PERCURSO, TURNO) VALUES (@PERCURSO, '${cleanSqlText(turno.TURNO)}');`;
}

function ordenarTurnosKm(turnos) {
  const ordem = { MANHA: 1, TARDE: 2, NOITE: 3 };
  return [...turnos].sort((a, b) => (ordem[a.TURNO] || 99) - (ordem[b.TURNO] || 99));
}

function ajustarMedicoesTurnos(turnos) {
  const ordenados = ordenarTurnosKm(turnos);
  const kmFinal = ordenados.length ? ordenados[0].MEDICAORETORNO : null;
  return ordenados.map((turno, indice) => {
    if (indice === 0) return turno;
    return {
      ...turno,
      MEDICAOSAIDA: kmFinal,
      MEDICAORETORNO: kmFinal
    };
  });
}

function normalizarLinha(linhaOriginal) {
  const linha = {};
  for (const [chave, valor] of Object.entries(linhaOriginal || {})) {
    linha[String(chave).toUpperCase()] = valor;
  }
  return linha;
}

function linhaKmCompleta(linha) {
  return ['APONTAMENTO_ID', 'VEICULO', 'MOTORISTA', 'ORIGEM', 'DESTINO', 'EMPRESA', 'FILIAL']
    .every((campo) => linha[campo] !== undefined && linha[campo] !== null && String(linha[campo]).trim() !== '');
}

const grupos = new Map();
for (const item of items) {
  const linha = normalizarLinha(item.json);
  if (!linhaKmCompleta(linha)) continue;
  const id = String(linha.APONTAMENTO_ID ?? '');
  if (!id) continue;
  if (!grupos.has(id)) grupos.set(id, []);
  grupos.get(id).push(linha);
}

return Array.from(grupos.entries()).map(([id, turnos]) => {
  const turnosAjustados = ajustarMedicoesTurnos(turnos);
  const sql = `DECLARE @USUARIO INT = 9996;
DECLARE @AGORA DATETIME = GETDATE();
DECLARE @PERCURSO INT;
DECLARE @PERCURSOS TABLE (PERCURSO INT, TURNO VARCHAR(20));

BEGIN TRY
  BEGIN TRANSACTION;
${turnosAjustados.map(blocoPercurso).join('\n')}
  COMMIT TRANSACTION;

  SELECT
    ${sqlInt(id, true, 'APONTAMENTO_ID')} AS apontamento_id,
    COUNT(1) AS percursos_integrados
  FROM @PERCURSOS;
END TRY
BEGIN CATCH
  IF @@TRANCOUNT > 0 ROLLBACK TRANSACTION;
  THROW;
END CATCH;`;

  return {
    json: {
      apontamento_id: Number(id),
      turnos_quantidade: turnosAjustados.length,
      sql_integracao: sql
    }
  };
});
