import { CayleyLab } from '@/components/labs/CayleyLab';
import { AnalysisLab } from '@/components/labs/AnalysisLab';
import { GeometryLab } from '@/components/labs/GeometryLab';
import { TopologyLab } from '@/components/labs/TopologyLab';
import { Compass } from 'lucide-react';

export default function LaboratoriosPage() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-8 sm:space-y-10">
      <div className="space-y-2 max-w-2xl">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--border)] text-[var(--accent)] text-xs font-bold">
          <Compass className="h-3.5 w-3.5" />
          Experimentación Matemática
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
          Laboratorios Matemáticos Interactivos
        </h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Cada laboratorio está vinculado con conceptos formales de Álgebra, Análisis, Geometría Diferencial y Topología para explorar definiciones, teoremas y contraejemplos de forma activa.
        </p>
      </div>

      <CayleyLab />
      <AnalysisLab />
      <GeometryLab />
      <TopologyLab />
    </div>
  );
}
