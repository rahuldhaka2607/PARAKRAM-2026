-- Private media stays out of ordinary metadata queries.
CREATE TABLE "ImageContent" (
    "storageKey" TEXT PRIMARY KEY REFERENCES "Image"("storageKey") ON DELETE CASCADE ON UPDATE CASCADE,
    "bytes" BYTEA NOT NULL
);
REVOKE ALL ON "ImageContent" FROM PUBLIC;

CREATE TABLE "RepairDocumentContent" (
    "storageKey" TEXT PRIMARY KEY REFERENCES "RepairDocument"("storageKey") ON DELETE CASCADE ON UPDATE CASCADE,
    "bytes" BYTEA NOT NULL
);
REVOKE ALL ON "RepairDocumentContent" FROM PUBLIC;
