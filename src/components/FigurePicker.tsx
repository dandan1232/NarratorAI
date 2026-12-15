import { Check, UserRound } from 'lucide-react';
import type { FigureId } from '../types';
import { figures } from '../figures/catalog';
import { FigureStage } from './FigureStage';

interface PickerProps {
  value?: FigureId;
  onChange: (id: FigureId | undefined) => void;
}

export function FigurePicker({ value, onChange }: PickerProps) {
  return (
    <fieldset>
      <legend className="text-sm font-medium text-gray-700 dark:text-gray-200">3D 形象</legend>
      {value && <FigureStage figure={value} className="w-full h-44 my-2" />}
      <div className="grid grid-cols-4 gap-2 mt-2">
        {[...figures, { id: undefined, name: '原头像' }].map(item => (
          <button key={item.name} type="button" aria-pressed={value === item.id}
            onClick={() => onChange(item.id)}
            className={`relative py-2 flex flex-col items-center gap-1 rounded-xl text-sm border transition-colors ${value === item.id
              ? 'bg-orange-50 text-orange-900 border-orange-400 ring-1 ring-orange-400 dark:bg-orange-950 dark:text-orange-100'
              : 'bg-white/60 text-gray-700 border-gray-200 hover:border-orange-400 dark:bg-gray-700 dark:text-gray-100 dark:border-gray-600'}`}>
            {item.id
              ? <img src={`/figures/${item.id}-face.webp`} className="w-12 h-12" alt="" />
              : <UserRound className="h-12 w-8 text-gray-400" />}
            {item.name}
            {value === item.id && <Check className="absolute -right-1 -top-1 h-4 w-4 p-0.5 text-white bg-orange-600 rounded-full" />}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
