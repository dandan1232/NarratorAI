import type { Companion } from '../types';
import { getFigure } from '../figures/catalog';

// 消息、列表等小头像用同一模型的本地预渲染图，避免每条消息都创建 3D 场景。
export function CompanionAvatar({ companion }: { companion: Pick<Companion, 'figure' | 'avatar'> }) {
  const figure = getFigure(companion.figure);
  if (figure) {
    return <img className="h-full w-full object-cover" style={{ background: figure.tint }} src={`/figures/${figure.id}-face.webp`} alt="" />;
  }
  return companion.avatar?.startsWith('data:')
    ? <img src={companion.avatar} alt="" className="w-full h-full object-cover" />
    : <>{companion.avatar}</>;
}
