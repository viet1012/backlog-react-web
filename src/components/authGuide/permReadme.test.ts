import { describe, expect, it } from 'vitest'

import { buildFilledPermReadme, buildPermReadme, EMPTY_PERM_INFO, fillPermInfo, permReadmeFileName, toCode } from './permReadme'

const FULL = { name: 'Kho F2', appCode: 'whf2', features: 'stock, nhập kho', admin: '12345', dbUser: '[whf2_app]', api: 'http://host:9000/' }

/** Các chỗ <…> còn lại, trừ chỗ người chạy SQL tự điền lúc dùng */
function leftovers(text: string): string[] {
  const manual = ['<EMP_CODE>', '<Dept>', '<Section>', '<...>', '<token>']
  return [...new Set(text.match(/<[A-Za-z][A-Za-z_]*>/g) ?? [])].filter((p) => !manual.includes(p) && !/^<(String|Page|SaveButton|Void|Response)>$/.test(p))
}

describe('toCode', () => {
  it('turns any label into a DB code', () => {
    expect(toCode(' nhập kho ')).toBe('NHAP_KHO')
    expect(toCode('Đơn_hàng')).toBe('DON_HANG')
    expect(toCode("x'; DROP TABLE t --")).toBe('X_DROP_TABLE_T')
    expect(toCode('A'.repeat(30), 20)).toHaveLength(20)
  })
})

describe('fillPermInfo', () => {
  it('uses the first feature in samples and all of them in the list', () => {
    expect(fillPermInfo('<FEATURE> | <FEATURES> | <APP_CODE> | /api/<app> | [<DB_USER>] | <API>', FULL))
      .toBe('STOCK | STOCK, NHAP_KHO | WHF2 | /api/whf2 | [whf2_app] | http://host:9000')
  })

  it('keeps placeholders of empty fields', () => {
    expect(fillPermInfo('<APP_CODE> <SITE_NAME>', EMPTY_PERM_INFO)).toBe('<APP_CODE> <SITE_NAME>')
  })

  it('cannot break out of the SQL string around the site name', () => {
    expect(fillPermInfo("N'<SITE_NAME>'", { ...FULL, name: "Kho'); DROP TABLE x --" })).toBe("N'Kho); DROP TABLE x --'")
  })
})

describe.each([['vi', false], ['en', true]])('README (%s)', (_, en) => {
  const readme = buildFilledPermReadme(en, FULL)

  it('has no site placeholder left when everything is filled in', () => {
    expect(leftovers(readme)).toEqual([])
  })

  it('closes every code fence', () => {
    expect((readme.match(/^```/gm) ?? []).length % 2).toBe(0)
    // giá trị thiếu lọt vào chữ (code mẫu có kiểu `| undefined` là hợp lệ)
    expect(readme.replaceAll('| undefined', '')).not.toContain('undefined')
  })

  it('only adds rows: the tables already exist in F2Database', () => {
    expect(readme).not.toMatch(/\b(DELETE FROM|TRUNCATE|DROP|(CREATE|ALTER) (TABLE|VIEW))\b/)
  })
})

describe('languages', () => {
  it('have the same sections', () => {
    const count = (en: boolean) => (buildPermReadme(en).match(/^#{1,3} /gm) ?? []).length
    expect(count(true)).toBe(count(false))
  })

  it('leave no Vietnamese in the English version', () => {
    expect(buildPermReadme(true).match(/[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/gi)).toBeNull()
  })
})

describe('permReadmeFileName', () => {
  it('adds the site name without accents', () => {
    expect(permReadmeFileName(EMPTY_PERM_INFO)).toBe('PERMISSIONS.md')
    expect(permReadmeFileName({ ...FULL, name: 'Kho hàng Đông' })).toBe('PERMISSIONS-Kho-hang-Dong.md')
  })
})
