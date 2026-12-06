'use strict'

const path = require('node:path')
const { ReportBase } = require('istanbul-lib-report')

class UncoveredLocationsReport extends ReportBase {
  constructor(opts = {}) {
    super(opts)
    this.projectRoot = opts.projectRoot || process.cwd()
    this.records = []
  }

  onStart() {
    this.records = []
  }

  onDetail(node) {
    const fc = node.getFileCoverage()
    const rel = path.relative(this.projectRoot, fc.path).split(path.sep).join('/')
    const add = (type, id, loc) => {
      if (loc && loc.start && loc.start.line >= 1) {
        this.records.push(`${rel}:${loc.start.line}:${loc.start.column + 1} ${type} ${id}`)
      }
    }
    for (const id of Object.keys(fc.statementMap)) {
      if (fc.s[id] === 0) add('statement', id, fc.statementMap[id])
    }
    for (const id of Object.keys(fc.fnMap)) {
      if (fc.f[id] === 0) add('function', id, fc.fnMap[id].decl ?? fc.fnMap[id].loc)
    }
    for (const id of Object.keys(fc.branchMap)) {
      if (fc.b[id].some(count => count === 0)) {
        for (const loc of fc.branchMap[id].locations) {
          if (loc) add('branch', id, loc)
        }
      }
    }
  }

  onEnd() {
    if (this.records.length === 0) return
    this.records.sort()
    console.log(`\nUncovered locations (per-file 100% gate): ${this.records.length}`)
    for (const record of this.records) console.log(`  ${record}`)
  }
}

module.exports = UncoveredLocationsReport
