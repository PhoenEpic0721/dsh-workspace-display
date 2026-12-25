import assert from 'node:assert/strict'
import path from 'node:path'

// The DSH loader expects one synchronous factory. Resolve local named imports
// at build time. Fail closed on syntax outside this small module contract.
export function bundle(entry, read, parse) {
  const modules = new Map(), visiting = new Set(), output = []
  function visit(file) {
    if (modules.has(file)) return modules.get(file)
    assert(!visiting.has(file), 'Circular import at ' + file)
    assert(/^(?:src|lib)\/[\w/-]+\.js$/.test(file), 'Unexpected client source ' + file)
    visiting.add(file)
    const source = read(file)
    const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' })
    const names = new Set(), imports = [], statements = []
    for (const node of ast.body) {
      if (node.type === 'ImportDeclaration') {
        const request = node.source.value
        assert(request.startsWith('./') || request.startsWith('../'), 'External import ' + request)
        const dependency = path.posix.join(path.posix.dirname(file), request)
        const fields = visit(dependency)
        const members = node.specifiers.map(spec => {
          assert.equal(spec.type, 'ImportSpecifier')
          assert(fields.has(spec.imported.name), 'Missing export in ' + dependency)
          return spec.imported.name + ':' + spec.local.name
        })
        imports.push('const {' + members.join(',') + '} = units[' + JSON.stringify(dependency) + '];')
      } else if (node.type === 'ExportNamedDeclaration') {
        const decl = node.declaration
        assert(decl && ['VariableDeclaration', 'FunctionDeclaration'].includes(decl.type), 'Unsupported export in ' + file)
        for (const part of decl.declarations ?? [decl]) {
          assert.equal(part.id.type, 'Identifier')
          names.add(part.id.name)
        }
        statements.push(source.slice(decl.start, decl.end))
      } else {
        assert(!node.type.startsWith('Export'), 'Use named declarations in ' + file)
        statements.push(source.slice(node.start, node.end))
      }
    }
    visiting.delete(file)
    modules.set(file, names)
    output.push('units[' + JSON.stringify(file) + '] = (() => {', ...imports, ...statements,
      'return {' + [...names].join(',') + '}', '})();')
    return names
  }
  visit(entry)
  return output.join('\n')
}
