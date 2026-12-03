-- Hunters' gear score lost its ranged-weapon boost: refetch their gear on the next refresh.
UPDATE "Character" SET "gearFetchedAt" = NULL WHERE "className" = 'Hunter';
