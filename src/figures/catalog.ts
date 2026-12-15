import type { EmotionType, FigureId } from '../types';

export const figures = [
  { id: 'chestnut', name: '栗栗', style: '焦糖猫耳', greeting: '猫耳朵竖起来了，今天想和我说点什么？', tint: '#ffdfb8' },
  { id: 'cloud', name: '云朵', style: '奶油兔耳', greeting: '陪你慢慢聊。想先说件开心的小事吗？', tint: '#ffdae2' },
  { id: 'mint', name: '阿澈', style: '薄荷熊耳', greeting: '耳机分你一半，来聊聊最近循环的那首歌吧。', tint: '#beebe0' },
] as const satisfies readonly { id: FigureId; name: string; style: string; greeting: string; tint: string }[];

export function getFigure(value?: string) {
  return figures.find(item => item.id === value);
}

export const moods: Record<EmotionType, string> = {
  neutral: '平静', loving: '心动', happy: '开心', excited: '兴奋', grateful: '感动',
  sad: '难过', angry: '生气', surprised: '惊讶', anxious: '不安', fearful: '害怕',
};
