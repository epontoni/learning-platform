export default function PrivacidadPage() {
  return (
    <div className="max-w-3xl mx-auto px-6 py-12 space-y-6">
      <h1 className="text-3xl font-extrabold text-[var(--text-primary)] tracking-tight">
        Política de Privacidad y Protección de Datos Personales
      </h1>
      <p className="text-xs text-[var(--text-muted)]">
        En cumplimiento de la Ley N.º 25.326 de Protección de los Datos Personales (República Argentina).
      </p>

      <section className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-6 space-y-3 text-sm text-[var(--text-secondary)] leading-relaxed">
        <h2 className="text-base font-bold text-[var(--text-primary)]">1. Datos que recopilamos</h2>
        <p>
          Recopilamos únicamente los datos necesarios para brindar el servicio educativo: nombre, apellido, correo electrónico, progreso académico, respuestas a ejercicios y conversaciones con el tutor IA asociadas exclusivamente a tu cuenta. No almacenamos datos de tarjetas bancarias: todos los pagos se procesan directamente en la infraestructura segura de Mercado Pago.
        </p>
      </section>

      <section className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-6 space-y-3 text-sm text-[var(--text-secondary)] leading-relaxed">
        <h2 className="text-base font-bold text-[var(--text-primary)]">2. Finalidad y confidencialidad</h2>
        <p>
          Tus datos y conversaciones privadas con el tutor IA nunca se exponen a otros estudiantes ni se venden a terceros. La telemetría pedagógica (preguntas, pistas y resoluciones autónomas) se emplea únicamente para personalizar tus recomendaciones y evaluar la eficacia didáctica de la plataforma.
        </p>
      </section>

      <section className="bg-[var(--bg-secondary)] border border-[var(--glass-border)] rounded-2xl p-6 space-y-3 text-sm text-[var(--text-secondary)] leading-relaxed">
        <h2 className="text-base font-bold text-[var(--text-primary)]">3. Derechos de acceso, rectificación y supresión</h2>
        <p>
          Podés actualizar tus datos personales, eliminar tus conversaciones del tutor IA o solicitar la supresión y anonimización completa de tu cuenta en cualquier momento desde tu panel de perfil (<code>/perfil</code>). Los comprobantes de operaciones comerciales se conservan anonimizados cuando la normativa contable o fiscal argentina así lo requiera.
        </p>
      </section>
    </div>
  );
}
