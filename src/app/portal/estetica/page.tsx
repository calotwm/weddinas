import { AestheticForm, AestheticPhotos } from "@/components/planner/aesthetic";
import { TeamImageGallery } from "@/components/planner/team-files";
import { WebOptionsForm } from "@/components/planner/web-options";
import { MAX_AESTHETIC_PHOTOS, MAX_STATIONERY } from "@/core/portal-service";
import { removeAestheticPhoto, saveAestheticGeneral, saveAestheticWeb, uploadAestheticPhotos } from "../actions";
import { getCurrentCouple } from "../data";

export default async function AestheticPage() {
  const couple = await getCurrentCouple();
  const { aesthetic } = couple;
  const web = aesthetic.web ?? { option: null, choices: {} };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-3xl text-forest">Estética</h2>
        <p className="mt-1 max-w-2xl text-sm text-ink/70">
          Cuéntennos qué les gusta: tipografías, colores, ideas y cómo quieren su web. Nos sirve para deco, elementos gráficos y para los proveedores.
        </p>
      </div>

      <h3 className="font-display text-2xl text-forest">General</h3>
      {/* Not keyed by the stored values: it saves itself as the couple types, and a remount would drop what they are typing. */}
      <AestheticForm aesthetic={aesthetic} save={saveAestheticGeneral} />
      <AestheticPhotos
        coupleId={couple.id}
        photoIds={aesthetic.photoIds}
        upload={uploadAestheticPhotos}
        remove={removeAestheticPhoto}
        max={MAX_AESTHETIC_PHOTOS}
      />
      <TeamImageGallery
        title="Elementos gráficos"
        description="Los elementos gráficos que eligieron, cargados por el equipo Weddinas."
        coupleId={couple.id}
        fileIds={couple.teamFiles.stationeryIds}
        max={MAX_STATIONERY}
        emptyText="Una vez que se elijan los diseños van a figurar acá."
      />

      <div className="flex flex-wrap items-center gap-3">
        <h3 className="font-display text-2xl text-forest">Web</h3>
        {web.url && (
          <a href={web.url} target="_blank" rel="noreferrer" className="btn-ghost btn-sm">
            Ver su web
          </a>
        )}
      </div>
      <WebOptionsForm
        web={web}
        dressCode={couple.publicInfo.dressCode}
        weddingDate={couple.weddingDate}
        save={saveAestheticWeb}
      />
    </div>
  );
}
