/** An entity as runEntities reads it; the contract's RunFrame.Entity assigns to it. */
export type RunFrameEntity = {
  name: string
  fields: readonly { name: string }[]
}

/** A frame as runEntities and resultFrame read it; the contract's RunFrame assigns to it. */
export type RunFrameReading<E extends RunFrameEntity = RunFrameEntity> = {
  version: string
  sha256: string
  entities: readonly E[]
}

/** A run's entities across every frame it adopted. A frame is read once by its
 *  `sha256`. Entities join by name and fields by name, a later frame's over an
 *  earlier one's, so a field a later frame drops still resolves. An entity a
 *  later frame names moves to the end. */
export function runEntities<E extends RunFrameEntity>(run: {
  frames: readonly RunFrameReading<E>[]
}): E[] {
  const entities = new Map<string, E>()
  const seen = new Set<string>()
  for (const frame of run.frames) {
    if (seen.has(frame.sha256)) continue
    seen.add(frame.sha256)
    for (const entity of frame.entities) {
      const held = entities.get(entity.name)
      const fields = new Map(
        (held?.fields ?? []).map((field) => [field.name, field]),
      )
      for (const field of entity.fields) fields.set(field.name, field)
      entities.delete(entity.name)
      entities.set(entity.name, {
        ...held,
        ...entity,
        fields: [...fields.values()],
      })
    }
  }
  return [...entities.values()]
}

/** The frame a result was written in: the one whose `version` is the result's
 *  `schemaVersion`, else undefined. */
export function resultFrame<F extends { version: string }>(
  run: { frames: readonly F[] },
  result: { schemaVersion: string },
): F | undefined {
  return run.frames.find((frame) => frame.version === result.schemaVersion)
}
