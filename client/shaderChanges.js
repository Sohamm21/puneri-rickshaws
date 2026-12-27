// Changes a built-in material's shader. A material can have several changes, each with its own
// `name`, and code that they add in the same place runs in the order they were added.
export function changeShader(material, name, change) {
  const changes = material.userData.shaderChanges ?? new Map();
  material.userData.shaderChanges = changes.set(name, change);
  material.onBeforeCompile = (shader) => {
    // Each one adds its code right after an #include, in front of what is there already.
    for (const apply of [...changes.values()].reverse()) apply(shader);
  };
  // Materials with the same changes share a program.
  material.customProgramCacheKey = () => [...changes.keys()].join(' ');
  return material;
}
