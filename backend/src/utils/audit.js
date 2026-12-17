/** Registra alterações relevantes para rastreabilidade (RNF12). Deve rodar dentro da transação. */
export function audit(tx, { usuarioId, entidade, entidadeId, acao, antes = null, depois = null }) {
  return tx.query(
    `INSERT INTO auditoria (usuario_id, entidade, entidade_id, acao, dados_anteriores, dados_novos)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [usuarioId, entidade, entidadeId, acao, antes && JSON.stringify(antes), depois && JSON.stringify(depois)],
  );
}
