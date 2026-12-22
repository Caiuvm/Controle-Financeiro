import Icon from './Icon';

// Categorias padrão; as criadas pelo usuário usam a etiqueta.
const ICONES = {
  Alimentação: 'utensils', Assinaturas: 'wifi', Educação: 'graduation', Lazer: 'ticket', Moradia: 'home',
  Saúde: 'heart', Transporte: 'car', Salário: 'banknote', Freelance: 'laptop', Investimentos: 'trending',
};

/** Ícone em um quadrado com a cor suavizada. */
export function IconTile({ icon, color, size = 20 }) {
  return <span className="tile" style={{ '--tile': color }} aria-hidden="true"><Icon name={icon} size={size} /></span>;
}

export default function CategoryIcon({ nome, cor }) {
  return <IconTile icon={ICONES[nome] ?? 'tag'} color={cor} />;
}
