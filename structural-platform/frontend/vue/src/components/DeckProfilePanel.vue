<script setup>
import { computed } from 'vue'
import {deckText} from '../deckslab/deckI18n.js'
import {deckStatus,deckMessage} from '../deckslab/deckMessages.js'
import {detailingWarnings,ATTACHMENT_SPACING_MAX_MM} from '../deckslab/detailingWarnings.js'
import {sectionNote,detailingText} from '../deckslab/deckReportText.js'
import DeckDecimalInput from './DeckDecimalInput.vue'
import { deckProfileGeometry,designBaseThicknessMm } from '../deckslab/deckProfileGeometry.js'
import { extendedDeckProperties } from '../deckslab/extendedDeckProperties.js'
import {deckDesignSectionInventory} from '../deckslab/deckDesignSectionInventory.js'
import {DECK_PROFILE_LIBRARY,deckLibraryProfile,applyDeckProfile,isLibraryShape} from '../deckslab/deckProfileLibrary.js'
import {STUD_MATERIAL_OPTIONS,studFromMaterialCode} from '../deckslab/serviceMaterialPresets.js'
const props=defineProps({profile:{type:Object,required:true},locale:{type:String,default:'vi'}})
const emit=defineEmits(['update:profile'])
const t=key=>deckText(props.locale,key)
const vi=computed(()=>props.locale==='vi')
const L=(viText,enText)=>vi.value?viText:enText
// Cover and bar diameters are entered in Section 06.2, which shows their warnings.
const detailing=computed(()=>detailingWarnings({profile:props.profile,bars:false}))
const slabWarnings=computed(()=>detailing.value.filter(x=>x.id==='TOPPING')),studWarnings=computed(()=>detailing.value.filter(x=>x.id!=='TOPPING'))
const fields=[
 ['name','Profile Name','text'],['pitchMm','sr — Rib spacing / Pitch (mm)'],
 ['topFlatMm','wt — Top flat width (mm)'],['bottomFlatMm','wb — Bottom flat width (mm)'],
 ['deckDepthMm','hr — Deck rib depth (mm)'],['nominalThicknessMm','tn — Nominal coated thickness (mm)'],
 ['coatingDeductionMm','tc — Coating thickness deduction, total (mm)'],
 ['slabTotalDepthMm','h — Overall slab depth (mm)'],
 ['steelDensityKgM3','Steel density (kg/m³)'],['concreteUnitWeightKnM3','Concrete unit weight (kN/m³)'],
 ['meshMiscPercent','Mesh and accessories (% of dead load)'],['steelModulusMpa','E steel (MPa)'],
]
const stiffenerFields=[
 ['topStiffenerWidthMm','Crest stiffener: opening (mm)'],['topStiffenerFaceMm','Crest stiffener: face (mm)'],['topStiffenerDepthMm','Crest stiffener: height (mm)'],
 ['bottomStiffenerWidthMm','Valley stiffener: opening (mm)'],['bottomStiffenerFaceMm','Valley stiffener: face (mm)'],['bottomStiffenerDepthMm','Valley stiffener: height (mm)'],
 ['ribsPerSheet','Ribs per sheet'],['lapFlatMm','Valley width at the side lap (mm)'],
]
const ASSUMED={
 PITCH:['bước sóng','rib pitch'],FLATS:['bề rộng cánh trên và dưới','crest and valley widths'],WEB:['hình chiếu ngang của bụng','horizontal web projection'],
 LAP:['đáy tại mí nối','side-lap valley'],STIFFENER:['kích thước gân dọc','stiffener dimensions'],RADIUS:['bán kính uốn 2 mm','2 mm bend radius'],
}
const library=computed(()=>deckLibraryProfile(props.profile.libraryId))
const libraryShape=computed(()=>isLibraryShape(props.profile))
const assumedText=computed(()=>library.value?.assumed.map(k=>ASSUMED[k][vi.value?0:1]).join(', ')??'')
const viFields={
 topStiffenerWidthMm:'Gân cánh trên: miệng (mm)',topStiffenerFaceMm:'Gân cánh trên: mặt (mm)',topStiffenerDepthMm:'Gân cánh trên: cao (mm)',
 bottomStiffenerWidthMm:'Gân cánh dưới: miệng (mm)',bottomStiffenerFaceMm:'Gân cánh dưới: mặt (mm)',bottomStiffenerDepthMm:'Gân cánh dưới: cao (mm)',
 ribsPerSheet:'Số sóng của một tấm',lapFlatMm:'Bề rộng đáy tại mí nối (mm)',
 name:'Tên loại tôn',pitchMm:'sr — Bước sóng (mm)',
 topFlatMm:'wt — Bề rộng cánh trên (mm)',bottomFlatMm:'wb — Bề rộng cánh dưới (mm)',
 deckDepthMm:'hr — Chiều cao sóng (mm)',nominalThicknessMm:'tn — Chiều dày tôn danh nghĩa (mm)',
 coatingDeductionMm:'tc — Tổng chiều dày lớp phủ trừ đi (mm)',
 slabTotalDepthMm:'h — Chiều dày sàn tổng thể (mm)',steelDensityKgM3:'Khối lượng riêng thép (kg/m³)',
 concreteUnitWeightKnM3:'Trọng lượng riêng bê tông (kN/m³)',
 meshMiscPercent:'Lưới thép và phụ kiện (% tĩnh tải)',steelModulusMpa:'E — Mô đun đàn hồi thép (MPa)',
 steelFyMPa:'Fy — Giới hạn chảy thép (MPa)',steelPoissonRatio:'ν — Hệ số Poisson',
 insideRadiusMm:'R — Bán kính uốn trong (mm)',fastenerSpacingMm:'Bước liên kết (mm)',
 shearStudDiameterMm:'Đường kính đinh (mm)',shearStudHeightMm:'Chiều cao đinh (mm)',
 shearStudSpacingMm:'Bước đinh dọc dầm (mm)',shearStudsPerRib:'Số đinh trong một sóng'
}
const inputLabel=(key,label)=>props.locale==='vi'?(viFields[key]||label):label
const steelDetails=[
 ['steelFyMPa','Fy — Steel yield strength (MPa)'],
 ['steelPoissonRatio','ν — Poisson ratio'],
 ['insideRadiusMm','Inside bend radius R (mm)'],
 ['fastenerSpacingMm','Fastener spacing (mm)'],
]
const studDetails=[
 ['shearStudDiameterMm','Shear stud diameter (mm)'],
 ['shearStudHeightMm','Shear stud height (mm)'],
 ['shearStudSpacingMm','Shear stud spacing (mm)'],
 ['shearStudsPerRib','Studs per rib'],
]
const selectedStudMaterial=computed(()=>studFromMaterialCode(props.profile.shearStudMaterialCode))
const geo=computed(()=>{try{return {data:deckProfileGeometry(props.profile),error:null}}catch(e){return {data:null,error:e.message}}})
const dims=computed(()=>geo.value.data?.points || [])
const designThickness=computed(()=>{try{return designBaseThicknessMm(props.profile)}catch{return null}})
const extra=computed(()=>geo.value.data?extendedDeckProperties(geo.value.data,props.profile):null)
const designInventory=computed(()=>geo.value.data?deckDesignSectionInventory(geo.value.data,props.profile):null)
const sketch=computed(()=>{
 if(!geo.value.data)return {path:'',concrete:'',width:700,height:240}
 const {pitchMm:p,deckDepthMm:h,slabTotalDepthMm:H}=props.profile
 const xp=(x)=>40+x*620/(p*3), yp=(y)=>205-y*170/H
 const deckPoints=[]
 for(let repeat=0;repeat<3;repeat++){
   for(const [i,[x,y]] of dims.value.entries()){
    if(repeat&&i===0)continue
    deckPoints.push([xp(repeat*p+x),yp(y)])
   }
 }
 const path=deckPoints.map(([x,y],i)=>`${i?'L':'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join(' ')
 const concrete=`M ${xp(0)} ${yp(H)} L ${xp(3*p)} ${yp(H)} L ${deckPoints.at(-1)[0]} ${deckPoints.at(-1)[1]} ${deckPoints.slice().reverse().map(pt=>`L ${pt[0]} ${pt[1]}`).join(' ')} Z`
 return {path,concrete,width:700,height:240,xp,yp}
})
const fmt=(v)=>Number.isFinite(v)?v.toFixed(3):'—'
function set(key,value,type){
 const next={...props.profile,[key]:type==='text'?value:type==='checkbox'?Boolean(value):type==='raw-number'?value:(value===''?null:Math.round(Number(value)*1000)/1000)}
 if(key==='nominalThicknessMm'||key==='coatingDeductionMm') next.designThicknessMm=Number(next.nominalThicknessMm)-Number(next.coatingDeductionMm)
 emit('update:profile',next)
}
</script>
<template>
<section class="profile-shell" :aria-label="L('Hình học tôn','Deck profile geometry')">
 <div class="profile-title"><h3>01 · {{t('geometry')}}</h3><small><template v-if="vi">THAM SỐ · HIỂN THỊ 3 BƯỚC SÓNG</template><template v-else>PARAMETRIC · 1 PITCH × 3 VIEW</template></small></div>
 <div class="profile-library">
  <label><span>{{L('Loại tôn','Deck profile')}}</span>
   <select :value="profile.libraryId??''" @change="emit('update:profile',applyDeckProfile(profile,$event.target.value))">
    <option v-for="p in DECK_PROFILE_LIBRARY" :key="p.id" :value="p.id">{{p.shape.name}} · {{p.supplier}}</option>
    <option value="">{{L('Tự nhập kích thước','Custom dimensions')}}</option>
   </select>
  </label>
  <p v-if="library"><strong v-if="!libraryShape">{{L('Đã chỉnh sửa so với thư viện.','Edited, no longer the library shape.')}}</strong>
   {{L('Khổ hữu dụng','Cover width')}} {{library.coverageMm}} mm. {{L('Kích thước giả định, cần đối chiếu tấm tôn thực tế:','Assumed dimensions, to check against the real sheet:')}} {{assumedText}}.
   <a :href="library.source" target="_blank" rel="noopener noreferrer">{{L('Trang của nhà cung cấp','Supplier page')}}</a>.
   {{L('Đổi loại tôn không đổi chiều dày, vật liệu và chiều dày sàn.','Changing the profile keeps the thickness, material and slab depth.')}}</p>
 </div>
 <section class="profile-detail-sections">
    <div class="profile-subgroup">
      <h4>{{L('Tôn deck','Steel Deck')}} · {{locale==='vi'?'Vật liệu, bán kính uốn và liên kết':'Material, Bends & Support Fastening'}}</h4>
      <div class="field-grid">
        <label v-for="[key,title] in steelDetails" :key="key"><span>{{inputLabel(key,title)}}</span>
          <DeckDecimalInput :model-value="profile[key]" :field-label="inputLabel(key,title)"
            :required="key==='steelFyMPa'||key==='steelPoissonRatio'"
            :min="key==='steelFyMPa'||key==='steelPoissonRatio'||key==='fastenerSpacingMm'?0.000000001:0"
            :max="key==='steelPoissonRatio'?0.5:null"
            :placeholder="key==='insideRadiusMm'||key==='fastenerSpacingMm'?L('Theo nhà sản xuất','From manufacturer'):''"
            @update:model-value="set(key,$event,'raw-number')" /></label>
        <label class="profile-toggle"><input type="checkbox" :checked="profile.deckFastenedToSupport===true"
          @change="set('deckFastenedToSupport',$event.target.checked,'checkbox')" /> {{locale==='vi'?'Tôn đã liên kết với gối':'Deck fastened to support'}}</label>
      </div>
      <p class="profile-subnote">{{locale==='vi'?'Bước bắn liên kết ≤ 400 mm (SDI C-2017 §3.1.B), kiểm tra ở C9. Bước > 460 mm được tính như không liên kết (AISI Bảng G5-5). Đinh chống cắt không thay cho liên kết tôn.':'Fastener spacing ≤ 400 mm (SDI C-2017 §3.1.B), checked in C9. Spacing above 460 mm counts as unfastened (AISI Table G5-5). Shear studs do not replace deck fasteners.'}}</p>
      <p v-if="profile.fastenerSpacingMm>ATTACHMENT_SPACING_MAX_MM" class="input-warning" role="alert">{{L('Bước bắn liên kết vượt 400 mm, C9 không đạt.','The fastener spacing exceeds 400 mm, C9 is not OK.')}}</p>
    </div>
    <div class="profile-subgroup">
      <h4><template v-if="vi">Đinh chống cắt · Hình học</template><template v-else>Shear Studs · Geometry</template></h4>
      <div class="field-grid">
        <label v-for="[key,title] in studDetails" :key="key"><span>{{inputLabel(key,title)}}</span>
          <DeckDecimalInput :model-value="profile[key]" :field-label="inputLabel(key,title)"
            :min="0.000000001" :placeholder="L('Chưa nhập','Not specified')"
            @update:model-value="set(key,$event,'raw-number')" /></label>
      </div>
      <label class="stud-material-label">{{locale==='vi'?'Vật liệu / cấp cơ tính của đinh':'Stud material / mechanical property class'}}
        <select :value="profile.shearStudMaterialCode||'AWS_TYPE_B'"
          @change="set('shearStudMaterialCode',$event.target.value,'text')">
          <option v-for="m in STUD_MATERIAL_OPTIONS" :key="m.code" :value="m.code">{{deckMessage(locale,m.name)}}</option>
        </select>
      </label>
      <p class="profile-subnote">{{L('Tham khảo','Reference')}} Fy = {{selectedStudMaterial?.fyMPa??'—'}} MPa, Fu = {{selectedStudMaterial?.fuMPa??'—'}} MPa.
        <strong v-if="selectedStudMaterial?.application==='BOLT_STYLE_ONLY'"><template v-if="vi">Cấp bu lông ISO không phải đinh hàn có mũ theo AWS. Không dùng cường độ bu lông để thiết kế liên kết liên hợp.</template><template v-else>ISO bolt property classes are NOT AWS qualified headed shear studs. Do not use bolt-grade strength for composite connector design.</template></strong>
        <span v-else><template v-if="vi">Kiểm tra chứng chỉ vật liệu AWS Type B và quy trình hàn đinh.</template><template v-else>Verify AWS Type B material certificate and stud-weld qualification.</template></span>
        <template v-if="vi">Đinh được tính ở S11 (uốn dương có đinh) và S12 (cấu tạo), không cộng vào S1 và tĩnh tải. Để trống bước đinh nếu không dùng.</template><template v-else>Studs are used in S11 (positive flexure with studs) and S12 (detailing), not in S1 or the dead load. Leave the spacing blank if there are none.</template></p>
      <ul v-if="studWarnings.length" class="input-warning" role="alert"><li v-for="x in studWarnings" :key="x.id">{{detailingText(locale,x)}}</li></ul>
    </div>
  </section>
 <div class="profile-grid">
  <div class="field-grid">
   <label v-for="[key,label,type] in fields" :key="key"><span>{{inputLabel(key,label)}}</span>
    <input v-if="type==='text'" type="text" :value="profile[key]??''"
      autocomplete="off" @change="set(key,$event.target.value,'text')" />
    <DeckDecimalInput v-else :model-value="profile[key]" :field-label="inputLabel(key,label)"
      :required="true" :min="key==='coatingDeductionMm'||key==='meshMiscPercent'?0:0.000000001"
      @update:model-value="set(key,$event,'raw-number')" /></label>
   <label v-for="[key,label] in stiffenerFields" :key="key"><span>{{inputLabel(key,label)}}</span>
    <DeckDecimalInput :model-value="profile[key]??null" :field-label="inputLabel(key,label)" :min="0"
      :placeholder="L('Không có','None')" @update:model-value="set(key,$event,'raw-number')" /></label>
  </div>
  <div class="profile-preview">
   <ul v-if="slabWarnings.length" class="input-warning" role="alert"><li v-for="x in slabWarnings" :key="x.id">{{detailingText(locale,x)}}</li></ul>
   <p class="preview-caption">{{profile.name||'DECK'}} · {{L('Mặt cắt ngang ba bước sóng','Transverse section across three pitches')}}</p>
   <svg v-if="geo.data" viewBox="0 0 700 255" role="img" :aria-label="L('Mặt cắt ngang ','Cross-section of ')+profile.name">
    <rect x="0" y="0" width="700" height="255" rx="8" fill="#f7fafc"/>
    <path :d="sketch.concrete" fill="#d5dee6" opacity=".85"/>
    <path :d="sketch.path" stroke="#1d5d83" stroke-width="3" fill="none" stroke-linejoin="round"/>
    <path d="M 40 205 H 660" stroke="#aebfce" stroke-dasharray="4 4"/>
    <line x1="40" y1="232" x2="247" y2="232" stroke="#385b78" stroke-width="1.2"/>
    <path d="M40 225V240 M247 225V240" stroke="#385b78"/>
    <text x="143" y="248" font-size="13" fill="#385b78" text-anchor="middle">sr = {{fmt(Number(profile.pitchMm))}} mm</text>
    <line x1="670" :y1="sketch.yp(profile.slabTotalDepthMm)" x2="670" y2="205" stroke="#385b78"/>
    <text x="663" y="110" font-size="12" fill="#385b78" text-anchor="end">h={{fmt(Number(profile.slabTotalDepthMm))}}</text>
    <text x="44" y="22" font-size="12" fill="#486d89"><template v-if="vi">BÊ TÔNG</template><template v-else>CONCRETE</template></text>
    <text x="660" y="224" font-size="12" fill="#1d5d83" text-anchor="end"><template v-if="vi">TÔN DECK ·</template><template v-else>STEEL DECK ·</template> t={{fmt(designThickness,3)}}</text>
   </svg>
   <p v-else class="invalid" role="alert">{{deckMessage(locale,geo.error)}}</p>
   <p class="profile-note"><template v-if="vi">Đường trung bình với góc nhọn, có gân dọc, không kể bán kính uốn và gân dập. Bề rộng cánh dưới là trung bình trên một tấm. Đáy tại mí nối không có gân.</template><template v-else>Mid-line with sharp corners and longitudinal stiffeners, without bend radii and embossments. The bottom flat is the average over one sheet. The side-lap valley has no stiffener.</template></p>
   <div class="design-thickness"><strong><template v-if="vi">Chiều dày tôn thiết kế:</template><template v-else>Design base steel thickness:</template> {{fmt(designThickness,3)}} mm</strong><span><template v-if="vi">t = chiều dày danh nghĩa − lớp phủ =</template><template v-else>t = nominal coated thickness − coating deduction =</template> {{fmt(Number(profile.nominalThicknessMm))}} − {{fmt(Number(profile.coatingDeductionMm))}} mm</span></div>
   <p class="warning"><template v-if="vi">Kiểm tra chiều dày lớp phủ và chiều dày thép nền theo tài liệu nhà sản xuất.</template><template v-else>Design base thickness = nominal coated thickness − total coating deduction. Verify coating thickness and measured steel base thickness against the actual manufacturer specification before final structural design.</template></p>
   <div v-if="geo.data" class="properties">
    <h4>02.1 · <template v-if="vi">Đặc trưng tiết diện nguyên / 1 m</template><template v-else>Gross Sectional Properties / 1 m</template></h4>
    <table><tbody>
     <tr><th>A<sub>s</sub></th><td>{{fmt(geo.data.gross.areaMm2M,1)}} mm²/m</td></tr>
     <tr><th>ȳ</th><td>{{fmt(geo.data.gross.centroidYmm)}} mm</td></tr>
     <tr><th>I<sub>xx,gross</sub></th><td>{{fmt(geo.data.gross.inertiaCm4M)}} cm⁴/m</td></tr>
     <tr><th>S<sub>top,gross</sub></th><td>{{fmt(geo.data.gross.sectionModulusTopMm3M,1)}} mm³/m</td></tr>
     <tr><th>S<sub>bot,gross</sub></th><td>{{fmt(geo.data.gross.sectionModulusBottomMm3M,1)}} mm³/m</td></tr>
     <tr><th><template v-if="vi">Chiều dài khai triển</template><template v-else>Developed length</template></th><td>{{fmt(geo.data.developedLengthMm)}} <template v-if="vi">mm/sóng</template><template v-else>mm/rib</template></td></tr>
     <tr><th><template v-if="vi">Khối lượng tôn</template><template v-else>Deck mass</template></th><td>{{fmt(geo.data.steel.massKgM2)}} kg/m²</td></tr>
     <tr><th><template v-if="vi">Trọng lượng tôn</template><template v-else>Deck self-weight</template></th><td>{{fmt(geo.data.steel.weightKnM2)}} kN/m²</td></tr>
     <tr><th><template v-if="vi">Thể tích bê tông</template><template v-else>Concrete volume</template></th><td>{{fmt(geo.data.concrete.volumeM3M2,4)}} m³/m²</td></tr>
     <tr><th><template v-if="vi">Trọng lượng bê tông ướt</template><template v-else>Concrete wet weight</template></th><td>{{fmt(geo.data.concrete.wetWeightKnM2)}} kN/m²</td></tr>
    </tbody></table>
    <p class="warning"><template v-if="vi">Tiết diện nguyên. Không dùng trực tiếp S và I nguyên làm sức kháng.</template><template v-else>GROSS ONLY · Do not use gross S and I as an effective AISI/SDI capacity.</template></p>

   </div>
  </div>
 </div>
</section>
    <section v-if="extra" id="deckslab-properties" class="design-properties-panel">
      <h4>02.2 · {{locale==='vi'?'Đặc trưng tiết diện thiết kế của tôn':'Deck Design Sectional Properties'}} · SDI, AISI</h4>
      <table><tbody>
        <tr><th><template v-if="vi">Trục trung hòa dẻo y</template><template v-else>Plastic neutral axis y</template><sub>PNA</sub></th><td>{{fmt(extra.steelFlexure.plasticNeutralAxisMm)}} mm</td></tr>
        <tr><th>Z<sub>x,gross</sub> <template v-if="vi">— mô đun dẻo nguyên</template><template v-else>— gross plastic modulus</template></th><td>{{fmt(extra.steelFlexure.plasticModulusGrossMm3M,1)}} mm³/m</td></tr>
        <tr><th>J<sub>gross</sub> <template v-if="vi">— xoắn thành mỏng</template><template v-else>— thin-wall torsion</template></th><td>{{fmt(extra.steelFlexure.torsionJThinwallMm4M,2)}} mm⁴/m</td></tr>
        <tr><th>r<sub>x,gross</sub></th><td>{{fmt(extra.pitchLocal.rxMm)}} mm</td></tr>
        <tr><th>I<sub>yy,gross</sub> <template v-if="vi">— hệ trục của một bước sóng</template><template v-else>— pitch-local axes</template></th><td>{{fmt(extra.pitchLocal.IyyMm4M/1e4)}} cm⁴/m</td></tr>
        <tr><th>I<sub>xy,gross</sub> <template v-if="vi">— hệ trục của một bước sóng</template><template v-else>— pitch-local axes</template></th><td>{{fmt(extra.pitchLocal.IxyMm4M/1e4)}} cm⁴/m</td></tr>
        <tr><th>I<sub>1,gross</sub> <template v-if="vi">— theo một bước sóng</template><template v-else>— pitch-local</template></th><td>{{fmt(extra.pitchLocal.I1Mm4M/1e4)}} cm⁴/m</td></tr>
        <tr><th>I<sub>2,gross</sub> <template v-if="vi">— theo một bước sóng</template><template v-else>— pitch-local</template></th><td>{{fmt(extra.pitchLocal.I2Mm4M/1e4)}} cm⁴/m</td></tr>
        <tr><th><template v-if="vi">Bề rộng bụng / t (hình học)</template><template v-else>Mean web flat width / t (geometric)</template></th><td>{{fmt(extra.steelFlexure.webFlatSlendernessApprox)}}</td></tr>
      </tbody></table>
      <h4 class="inventory-heading">02.2.1 · <template v-if="vi">AISI S100 · Tiết diện hữu hiệu của tôn khi thi công</template><template v-else>AISI S100 Material &amp; Effective Steel Section Screens — Construction</template></h4>
      <p class="inventory-description"><template v-if="vi">Tính theo phương pháp bề rộng hữu hiệu từ hình học, chiều dày, Fy và E đã nhập. Chỉ xét tôn thép, không phải độ cứng liên hợp khi sử dụng.</template><template v-else>Automatic EWM calculations use the currently entered deck geometry, design base thickness, Fy and E. Results are steel-only. They do not represent composite Service-stage cracked stiffness or a verified member strength.</template></p>
      <table class="engineering-inventory">
        <thead><tr><th><template v-if="vi">Thông số / điều khoản</template><template v-else>Parameter / AISI clause</template></th><th><template v-if="vi">Giá trị</template><template v-else>Calculated value</template></th><th><template v-if="vi">Trạng thái</template><template v-else>Status</template></th></tr></thead>
        <tbody>
          <tr v-for="item in designInventory?.rows||[]" :key="item.id">
            <th scope="row"><strong>{{deckMessage(locale,item.label)}}</strong><small>{{item.reference}}</small></th>
            <td class="inventory-value">{{item.value===null?'—':fmt(item.value)}} <span v-if="item.value!==null">{{item.unit}}</span></td>
            <td><span v-if="sectionNote(locale,item.id)" class="inventory-note" tabindex="0" :aria-describedby="'deck-note-'+item.id"><span class="inventory-status">{{deckStatus(locale,item.status)}} <span aria-hidden="true">ⓘ</span></span><span :id="'deck-note-'+item.id" class="inventory-tip" role="tooltip">{{sectionNote(locale,item.id)}}</span></span>
            <span v-else class="inventory-status" :class="{'inventory-calculated':item.status==='CALCULATED'||item.status==='CALCULATED_PLATE'||item.status==='PRELIMINARY_EWM'||item.status==='PRELIMINARY_G2'}">{{deckStatus(locale,item.status)}}</span><small class="inventory-explanation">{{deckMessage(locale,item.detail)}}</small></td>
          </tr>
        </tbody>
      </table>
      <p class="warning"><strong>{{deckStatus(locale,designInventory?.status||'REVIEW_REQUIRED')}}.</strong> {{deckMessage(locale,designInventory?.qualification)}} {{deckMessage(locale,designInventory?.scope)}}</p>
      <p class="warning"><template v-if="vi">Sức kháng ép bụng phụ thuộc gối và liên kết (06.1). Liên kết trượt cần đúng loại tôn đã chứng nhận (06.2).</template><template v-else>Web crippling capacity depends on support bearing/fastening and design reactions (06.1), whereas composite shear bond requires the exact qualified profile and test evidence (06.2). Neither is inferred from Fy or a rectangular plate calculation.</template></p>
    </section>
</template>
<style scoped>
.input-warning{margin:10px 0;padding:10px 14px;border-left:4px solid #b36b00;background:#fff6e5;color:#6b4200;font-size:13px;line-height:1.6;list-style:none}
.profile-library{display:grid;grid-template-columns:minmax(220px,320px) minmax(0,1fr);gap:16px;align-items:end;margin-bottom:16px;padding:14px;border:1px solid #bacad9;border-radius:9px;background:#f0f6fa;color:#111}
.profile-library label{display:flex;flex-direction:column;gap:6px;font-size:14px;font-weight:600}.profile-library select{min-height:44px;padding:8px 10px;border:1px solid #afc5d5;border-radius:6px;background:#fff;color:#111;font-size:16px}
.profile-library p{margin:0;font-size:13px;line-height:1.6}
@media(max-width:700px){.profile-library{grid-template-columns:1fr}}
.profile-shell{padding:18px;border:1px solid #bacad9;border-radius:11px;background:#fff}
.profile-title{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:16px}.profile-title h3{margin:0;color:#203b58;font-size:18px}.profile-title small{color:#7791a8;font-size:10px}
.profile-grid{display:grid;grid-template-columns:minmax(230px,37%) minmax(0,1fr);gap:16px}
.field-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.field-grid label{display:flex;flex-direction:column;gap:5px;font-size:12px;color:#526d83}
.field-grid input{box-sizing:border-box;width:100%;padding:9px;border:1px solid #b9cad7;border-radius:6px;background:#fbfdff;color:#223b55}
.profile-preview{min-width:0}.preview-caption{font-size:12px;color:#5e7990;margin:0 0 7px}.profile-preview svg{width:100%;border:1px solid #dde6ee;border-radius:8px;box-sizing:border-box}
.profile-note{color:#7b8794;font-size:11px;line-height:1.5}.properties{padding-top:12px}.properties h4{font-size:15px;margin:4px 0 9px}.properties table{width:100%;border-collapse:collapse;font-size:13px}.properties th,.properties td{border-bottom:1px solid #edf0f3;padding:7px 5px;text-align:left}.properties td{text-align:right;font-variant-numeric:tabular-nums}.properties th{font-weight:500}.warning{color:#9a702a;font-size:11px;line-height:1.6}.invalid{color:#af3434}
@media(max-width:1050px){.profile-grid{grid-template-columns:1fr}}@media(max-width:540px){.field-grid{grid-template-columns:1fr}.profile-title{align-items:flex-start;flex-direction:column}}
.design-thickness{margin:10px 0;padding:12px;background:#e8f2f8;border-radius:7px;color:#1f4c70;display:flex;flex-direction:column;gap:5px}.design-thickness span{font-size:12px}.pending{color:#9c6f20;font-weight:700;font-size:11px}.properties td{overflow-wrap:anywhere}

/* Section 02.2 is a separate full-width card, matching the 03 span-model hierarchy. */
.design-properties-panel{
  width:100%;box-sizing:border-box;padding:22px 24px;
  border:1px solid #bacad9;border-radius:11px;background:#fff;
  margin-top:16px;min-width:0;
}
.design-properties-panel h4{font-size:19px;line-height:1.4;margin:0 0 16px;color:#234766}
.design-properties-panel table{width:100%;border-collapse:collapse;table-layout:fixed}
.design-properties-panel th,.design-properties-panel td{
  padding:12px 14px;border-bottom:1px solid #e1e8ef;
  font-size:15px;line-height:1.5;vertical-align:middle;
}
.design-properties-panel th{text-align:left;font-weight:550;width:64%;overflow-wrap:anywhere}
.design-properties-panel td{text-align:right;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.design-properties-panel .warning{font-size:13px;line-height:1.75;margin-top:16px}
.profile-shell .profile-title h3{font-size:19px}
.profile-shell .profile-title small{font-size:12px}
.field-grid label{font-size:14px;line-height:1.5}
.field-grid input{font-size:16px;min-height:44px}
.preview-caption{font-size:14px}
.profile-note,.design-thickness span{font-size:13px}
.design-thickness strong{font-size:16px}
.profile-shell .properties h4{font-size:18px}
.profile-shell .properties th,.profile-shell .properties td{font-size:15px;padding:11px 8px}
.profile-shell .warning,.profile-shell .invalid{font-size:13px;line-height:1.6}
@media(max-width:600px){
 .design-properties-panel{padding:16px 12px}
 .design-properties-panel th,.design-properties-panel td{font-size:13px;padding:10px 6px}
 .design-properties-panel th{width:60%}
}
.profile-detail-sections{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin-bottom:18px}
.profile-subgroup{border:1px solid #d2e1ec;border-radius:9px;padding:14px;background:#f8fbfd}
.profile-subgroup h4{margin:0 0 13px;font-size:16px;color:#244b6b}
.profile-subgroup .field-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
.profile-toggle{display:flex!important;flex-direction:row!important;align-items:center;gap:8px;font-size:13px!important;line-height:1.5}
.profile-toggle input{width:18px;height:18px;flex:none}
.profile-subnote{font-size:12px;line-height:1.6;color:#647b90}
@media(max-width:850px){.profile-detail-sections{grid-template-columns:1fr}}
@media(max-width:510px){.profile-subgroup .field-grid{grid-template-columns:1fr}}

/* Readability: black text for all Deck profile/stud input labels, numeric values,
   placeholders and Section 02 property tables. Keep invalid input red. */
.profile-shell,
.design-properties-panel { color:#111111; }
.profile-shell .profile-title h3,
.profile-shell .profile-title small,
.profile-shell .profile-subgroup h4,
.profile-shell .field-grid label,
.profile-shell .field-grid label span,
.profile-shell .profile-toggle,
.profile-shell .profile-subnote,
.profile-shell .profile-note,
.profile-shell .preview-caption,
.profile-shell .properties h4,
.profile-shell .properties th,
.profile-shell .properties td,
.profile-shell .design-thickness,
.profile-shell .design-thickness strong,
.profile-shell .design-thickness span,
.profile-shell .warning,
.design-properties-panel h4,
.design-properties-panel th,
.design-properties-panel td,
.design-properties-panel .warning,
.design-properties-panel .pending {
 color:#111111;
}
.profile-shell .field-grid input:not([type="checkbox"]),
.profile-shell :deep(input[inputmode="decimal"]) {
 color:#111111;
 caret-color:#111111;
 -webkit-text-fill-color:#111111;
}
.profile-shell .field-grid input::placeholder,
.profile-shell :deep(input[inputmode="decimal"]::placeholder) {
 color:#333333;
 opacity:1;
}
.profile-shell :deep(input[aria-invalid="true"]) {
 color:#111111;
 border-color:#b43d3d;
}
.profile-shell :deep(.numeric-error),
.profile-shell .invalid { color:#b42318; }
.profile-subgroup .stud-material-label{display:flex;flex-direction:column;gap:7px;font-size:14px;color:#111}
.profile-subgroup .stud-material-label select{box-sizing:border-box;width:100%;min-height:44px;background:#fff;border:1px solid #afc5d5;border-radius:6px;color:#111;padding:8px 10px;font-size:14px}
.profile-subgroup .stud-material-label option{color:#111}
.inventory-heading{margin-top:22px!important}
.inventory-description{font-size:14px;color:#111;line-height:1.7}
.engineering-inventory th,.engineering-inventory td{vertical-align:top!important}
.engineering-inventory th:first-child{width:42%}
.engineering-inventory td:nth-child(2){width:24%;text-align:right;font-variant-numeric:tabular-nums}
.engineering-inventory td:nth-child(3){width:34%;text-align:left}
.engineering-inventory th small,.engineering-inventory .inventory-explanation{display:block;font-size:12px;font-weight:400;color:#3e4550;line-height:1.5;margin-top:5px}
.engineering-inventory .inventory-status{font-size:12px;font-weight:700;color:#855d18;overflow-wrap:anywhere}
.inventory-note{position:relative;display:inline-block;cursor:help}
.inventory-tip{display:none;position:absolute;z-index:20;right:0;bottom:calc(100% + 6px);width:min(360px,75vw);padding:11px 13px;border-radius:8px;background:#163751;color:#fff;font-size:13px;font-weight:400;line-height:1.55;text-align:left;box-shadow:0 6px 20px #0003}
.inventory-note:hover .inventory-tip,.inventory-note:focus .inventory-tip{display:block}
.engineering-inventory .inventory-status.inventory-calculated{color:#1a644f}
@media(max-width:700px){.engineering-inventory th,.engineering-inventory td{font-size:12px!important;padding:8px 4px!important}}
</style>