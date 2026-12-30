export const openNames = {
  channel: 'Channel',
  angle: 'Angle',
  double_angle: 'Double Angle',
  tee: 'Tee',
  circle: 'Circle',
}
export function openSettings(profile, tr) {
  const ch = profile === 'channel',
    tee = profile === 'tee',
    pair = profile === 'double_angle',
    circle = profile === 'circle',
    angle = profile === 'angle'
  const initial = {
    profile,
    method: 'LRFD',
    fy: 345,
    fu: 450,
    ae: '',
    n: -50,
    mx: angle ? 0 : 2,
    my: 0,
    vx: 0,
    vy: circle || angle ? 0 : 5,
    torque: 0,
  }
  const fields = [],
    options = []
  const add = (key, v, s, u, en, vi) => {
    initial[key] = v
    fields.push([key, s, u, tr(en, vi)])
  }
  const select = (key, title, choices) => {
    initial[key] = choices[0][0]
    options.push({ key, title, choices })
  }
  if (circle) add('diameter', 100, 'D', 'mm', 'Solid diameter', 'Đường kính đặc')
  else {
    add('depth', ch ? 200 : tee ? 140 : 80, 'd', 'mm', 'Overall depth', 'Chiều cao toàn tiết diện')
    add(
      'width',
      tee ? 120 : 80,
      'b',
      'mm',
      pair ? 'Individual leg width' : 'Width',
      pair ? 'Bề rộng một cánh góc' : 'Bề rộng',
    )
    if (ch || tee) {
      add('web_thickness', 8, 'tw', 'mm', 'Web thickness', 'Chiều dày bụng')
      add('flange_thickness', 10, 'tf', 'mm', 'Flange thickness', 'Chiều dày cánh')
    } else add('thickness', 10, 't', 'mm', 'Leg thickness', 'Chiều dày cánh góc')
    if (pair) {
      add('distance', 10, 'g', 'mm', 'Clear gap > 0', 'Khe hở giữa hai lưng')
      add('spacing', 300, 'a', 'mm', 'Connector spacing', 'Bước liên kết')
      select('connector', tr('E6 · Intermediate connectors', 'E6 · Liên kết trung gian'), [
        ['welded', tr('Welded / pretensioned', 'Hàn / bu lông căng trước')],
        ['snug', tr('Snug-tight bolts', 'Bu lông siết chặt vừa (snug-tight)')],
      ])
    }
  }
  if (angle) {
    add('lb', 2000, 'Lb', 'mm', 'Unbraced length', 'Chiều dài không giằng')
    add('length', 2000, 'L', 'mm', 'Pin-ended length', 'Chiều dài hai đầu khớp')
    select('angleMode', tr('E5 · Axial load', 'E5 · Tải dọc'), [
      ['centroid', tr('Centroid · K=1', 'Qua trọng tâm · K=1')],
      ['long', tr('E5(a) · long or vertical equal leg', 'E5(a) · cánh dài hoặc cánh đứng khi đều')],
      ['short', tr('E5(a) · short leg', 'E5(a) · cánh ngắn')],
    ])
    select('braced', tr('F10 · Continuous lateral-torsional restraint', 'F10 · Giằng uốn xoắn liên tục'), [
      [false, tr('Unrestrained', 'Không giằng')],
      [true, tr('Confirmed', 'Đã xác nhận')],
    ])
  } else {
    for (const axis of ch ? ['x', 'y', 'z'] : ['x', 'y'])
      add(
        'kl' + axis,
        3000,
        'KL' + axis,
        'mm',
        axis === 'z' ? 'Effective torsional length' : 'Effective length',
        axis === 'z' ? 'Chiều dài tính toán xoắn' : 'Chiều dài tính toán',
      )
    if (!circle) add('lb', 1000, 'Lb', 'mm', 'Unbraced length', 'Chiều dài không giằng')
  }
  if (pair || tee)
    select('reverse', tr('F9 · Stem tip compressed elsewhere', 'F9 · Đầu bụng chịu nén ở vị trí khác'), [
      [true, tr('Yes / unknown', 'Có / chưa rõ')],
      [false, tr('No', 'Không')],
    ])
  const notes = {
    circle: tr(
      'Solid round bar. F11 uses resultant bending. No G6 hollow-section shear rule applies. Transverse shear needs a separate assessment.',
      'Thanh tròn đặc. F11 dùng mô men tổng hợp. Không áp dụng G6 của ống rỗng. Cần kiểm tra cắt riêng.',
    ),
    channel: tr(
      'Rolled channel, loads through shear center. F2 requires a compact web and flanges and Ix > Iy. Cb = 1.',
      'Thép U cán, tải qua tâm cắt. F2 yêu cầu bụng và cánh đặc chắc, Ix > Iy. Cb = 1.',
    ),
    tee: tr(
      'Rolled tee, flange above. F9 covers Mx only. Positive Mx compresses the flange.',
      'Thép T cán, cánh trên. F9 chỉ xét Mx. Mx dương gây nén cánh.',
    ),
    angle: tr(
      'E5(a) assumes an individual member, same leg at both ends, welded or at least two bolts per end, no transverse loads. Unrestrained F10 geometric bending only for equal legs without compression, Cb = 1. Combined loading needs H2 principal-axis checks.',
      'E5(a) giả thiết thanh riêng lẻ, cùng cánh ở hai đầu, hàn hoặc ít nhất hai bu lông mỗi đầu, không có tải ngang. F10 không giằng chỉ xét góc đều không chịu nén, Cb = 1. Tải kết hợp cần kiểm tra H2 theo trục chính.',
    ),
    double_angle: tr(
      'Back-to-back with separators, equal load share and rigid heel links. E6 assumes slip-resistant ends, K = 1 between connectors. Verify detailing separately. F9 only for Mx. Positive Mx compresses vertical toes.',
      'Hai thép góc ghép lưng có bản đệm, liên kết cứng, chia tải đều. E6 giả thiết hai đầu chống trượt, K = 1 giữa các liên kết. Kiểm tra cấu tạo riêng. F9 chỉ xét Mx. Mx dương nén đầu cánh đứng.',
    ),
  }
  return { initial, fields, options, note: notes[profile] }
}
