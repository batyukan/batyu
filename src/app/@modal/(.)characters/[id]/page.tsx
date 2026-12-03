// Clicking a character anywhere on the site opens it in a pop-up over the current page.

import { notFound } from "next/navigation";
import { CharacterDetail } from "../../../../components/site/CharacterDetail";
import { Modal } from "../../../../components/site/Modal";

export const dynamic = "force-dynamic";

export default async function CharacterModal({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  return (
    <Modal>
      <CharacterDetail id={id} />
    </Modal>
  );
}
