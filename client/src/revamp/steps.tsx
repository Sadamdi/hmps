import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { ReactNode } from 'react';

/** Formulir panjang yang dibagi beberapa langkah. Semua langkah boleh dibuka langsung. */
export function StepBar({ steps, current, onPick }: { steps: readonly string[]; current: number; onPick: (i: number) => void }) {
	return (
		<ol className="ui-steps" aria-label="Langkah">
			{steps.map((label, i) => (
				<li key={label}>
					<button
						type="button"
						aria-current={i === current ? 'step' : undefined}
						onClick={() => onPick(i)}
						className={cn(i <= current && 'is-reached', i === current && 'is-current')}>
						<span className="sr-only">Langkah {i + 1}: </span>
						{label}
					</button>
				</li>
			))}
		</ol>
	);
}

export function StepNav({ current, onPick, error, children }: { current: number; onPick: (i: number) => void; error?: string; children?: ReactNode }) {
	return (
		<div className="space-y-3">
			{error ? (
				<p role="alert" className="rounded-[10px] border border-destructive/40 bg-destructive/10 p-3 text-[15px] text-destructive">
					{error}
				</p>
			) : null}
			<div className="flex flex-wrap gap-2">
				{current > 0 ? (
					<Button type="button" variant="outline" onClick={() => onPick(current - 1)} className="ui-press h-12 rounded-[10px] px-5">
						Kembali
					</Button>
				) : null}
				<Button type="button" onClick={() => onPick(current + 1)} className="ui-press h-12 min-w-[9rem] flex-1 rounded-[10px]">
					Lanjut
				</Button>
				{children}
			</div>
		</div>
	);
}
