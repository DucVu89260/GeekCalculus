<script setup>
import { useId } from 'vue'

defineProps({ kind: { type: String, required: true } })
const uid = useId()
const steel = 'url(#' + uid + '-steel)'
const plate = 'url(#' + uid + '-plate)'
const bolt = '#' + uid + '-bolt'
const column = '#' + uid + '-column'
const beam = '#' + uid + '-beam'
const tube = '#' + uid + '-tube'
</script>

<template>
  <!-- Schematic elevations and plan views for the connection picker only. -->
  <g stroke="#142f4d" stroke-width="2" stroke-linejoin="round" :fill="steel">
    <defs>
      <linearGradient :id="uid+'-steel'" x2="0" y2="1">
        <stop stop-color="#102943"/><stop offset=".55" stop-color="#426a92"/><stop offset="1" stop-color="#193553"/>
      </linearGradient>
      <linearGradient :id="uid+'-plate'" x2=".6" y2="1">
        <stop stop-color="#dae9f4"/><stop offset="1" stop-color="#688bad"/>
      </linearGradient>
      <g :id="uid+'-bolt'">
        <path d="M-6 0L-3-5H3L6 0L3 5H-3Z" fill="#ffbc24"/>
        <path d="M-3-1L-1-3H2" stroke="#fff4be" fill="none" stroke-width="1.5"/>
      </g>
      <g :id="uid+'-column'">
        <path d="M15 11L24 5H65L56 11Z" :fill="plate"/>
        <path d="M15 11H56V104H15Z"/>
        <path d="M15 11H22V104H15ZM48 11H56V104H48Z" fill="#7397ba"/>
        <path d="M56 11L65 5V98L56 104Z" fill="#122943"/>
      </g>
      <g :id="uid+'-beam'">
        <path d="M67 34L77 27H171L161 34Z" :fill="plate"/>
        <path d="M67 34H161V78H67Z"/>
        <path d="M67 34H161V40H67ZM67 72H161V78H67Z" fill="#7495b6"/>
        <path d="M161 34L171 27V33L168 35V67L171 65V71L161 78V72L165 69V37L161 40Z" :fill="plate"/>
      </g>
      <g :id="uid+'-tube'">
        <path d="M13 68L24 60H168L157 68Z" :fill="plate"/>
        <path d="M13 68H157V96H13Z"/>
        <path d="M157 68L168 60V88L157 96Z" fill="#7596b5"/>
        <path d="M160 71L165 67V85L160 89Z" fill="#132840"/>
      </g>
    </defs>

    <g v-if="kind.endsWith('_splice')" :transform="kind.includes('column') ? 'translate(90 56) rotate(90) scale(.64 1) translate(-90 -56)' : undefined">
      <template v-if="kind === 'hss_splice'">
        <use :href="tube" y="-23"/>
        <path d="M79 26H90V91H79ZM90 26H101V91H90Z" :fill="plate"/>
        <path d="M66 33H114M66 84H114" stroke-width="6"/>
        <path d="M70 26V40M110 26V40M70 77V91M110 77V91" stroke="#ed9f0c" stroke-width="7"/>
      </template>
      <template v-else>
        <path d="M12 30L24 21H170L158 30Z" :fill="plate"/>
        <path d="M12 30H158V82H12Z"/>
        <path d="M12 30H158V37H12ZM12 75H158V82H12Z" fill="#789aba"/>
        <path d="M85 22V82" stroke-width="4"/>
        <g v-if="kind.startsWith('bolted')">
          <path d="M46 20H124V31H46ZM46 82H124V93H46ZM47 40H123V72H47Z" :fill="plate"/>
          <g v-for="x in [57,73,97,113]" :key="x">
            <use :href="bolt" :x="x" y="49"/><use :href="bolt" :x="x" y="63"/>
          </g>
        </g>
        <path v-else d="M85 23L81 30L89 38L81 46L89 54L81 62L89 70L81 78L85 82" fill="none" stroke="#ffb428" stroke-width="6"/>
      </template>
    </g>

    <g v-else-if="kind === 'beam_column_joint'">
      <path d="M71 5H109V107H71Z"/>
      <path d="M71 5H78V107H71ZM102 5H109V107H102Z" fill="#7397ba"/>
      <path d="M8 34H71V82H8ZM109 34H172V82H109Z"/>
      <path d="M8 34H71V41H8ZM8 75H71V82H8ZM109 34H172V41H109ZM109 75H172V82H109Z" fill="#7495b6"/>
      <path d="M38 27H71V34H38ZM38 82H71V89H38ZM109 27H142V34H109ZM109 82H142V89H109Z" :fill="plate"/>
      <path d="M52 46H71V70H52ZM109 46H128V70H109Z" :fill="plate"/>
      <path d="M81 40H99V46H93V70H99V76H81V70H87V46H81Z" :fill="plate"/>
      <g v-for="x in [60,120]" :key="x"><use :href="bolt" :x="x" y="52"/><use :href="bolt" :x="x" y="64"/></g>
    </g>
    <g v-else-if="kind === 'clevis_pin'">
      <path d="M10 46H64V66H10ZM109 46H169V66H109Z"/>
      <path d="M48 36H94A20 20 0 0 1 94 76H48Z" :fill="plate"/>
      <path d="M132 27H91A29 29 0 0 0 91 85H132Z" fill="#52789c"/>
      <circle cx="90" cy="56" r="17" fill="#ffbe28"/><circle cx="90" cy="56" r="9" :fill="plate"/>
    </g>
    <g v-else-if="kind === 'cross_brace'">
      <path d="M22 94L158 18M22 18L158 94" stroke-width="19"/>
      <path d="M22 90L158 14M22 14L158 90" stroke="#6889a9" stroke-width="5"/>
      <path d="M61 34H119V78H61Z" :fill="plate"/>
      <g v-for="x in [71,109]" :key="x"><use :href="bolt" :x="x" y="45"/><use :href="bolt" :x="x" y="67"/></g>
    </g>
    <g v-else-if="kind === 'truss_node'">
      <path d="M12 85H168M33 12L90 85L147 12M90 85V7" stroke-width="19"/>
      <path d="M13 78H167M40 8L90 71L140 8" stroke="#7396b5" stroke-width="5" fill="none"/>
      <path d="M46 85V64L73 32H107L134 64V85Z" :fill="plate"/>
      <use v-for="x in [58,90,122]" :key="x" :href="bolt" :x="x" y="76"/>
      <use :href="bolt" x="72" y="52"/><use :href="bolt" x="108" y="52"/><use :href="bolt" x="90" y="42"/>
    </g>
    <g v-else-if="kind === 'brace_gusset' || kind === 'hss_slotted_gusset'">
      <path d="M18 9H43V78H167V101H18Z"/>
      <path d="M43 78V28H76L113 59V78Z" :fill="plate"/>
      <g transform="translate(65 61) rotate(-23) scale(.94 1)">
        <path v-if="kind === 'brace_gusset'" d="M-6-11H109V11H-6ZM-6-11H109V-6H-6Z"/>
        <path v-else d="M12-17H109V17H12V5H54V-5H12ZM12-17L20-23H117L109-17Z"/>
        <template v-if="kind === 'brace_gusset'"><use :href="bolt" x="4"/><use :href="bolt" x="21"/></template>
        <path v-else d="M12-5H54V5H12" fill="#ffbd32"/>
      </g>
    </g>
    <g v-else-if="kind.startsWith('hss_')">
      <use :href="tube" :y="kind === 'hss_x' ? -25 : 0"/>
      <template v-if="kind === 'hss_t_y' || kind === 'hss_x'">
        <path d="M70 10H99V67H70ZM99 10L109 5V60L99 67Z"/>
        <path d="M70 10L80 5H109L99 10Z" :fill="plate"/>
        <path v-if="kind === 'hss_x'" d="M70 71H99V103H70ZM99 71L109 64V96L99 103Z"/>
        <path :d="kind==='hss_x' ? 'M64 41H105M64 72H105' : 'M65 66H104'" stroke="#ffb323" stroke-width="5"/>
      </template>
      <path v-else-if="kind === 'hss_k_n'" d="M17 14H48L88 66H56ZM90 66L130 14H161L122 66Z"/>
      <path v-else-if="kind === 'hss_longitudinal_plate'" d="M38 64V23H132V64ZM38 23L46 17H140L132 23Z" :fill="plate"/>
      <path v-else-if="kind === 'hss_transverse_plate'" d="M71 70V22L102 9V58ZM71 22V70H81V22L112 9H102Z" :fill="plate"/>
      <path v-else-if="kind === 'hss_through_plate'" d="M75 14H95V104H75ZM95 14L106 7V97L95 104Z" fill="#f5b536"/>
      <g v-else>
        <path d="M55 89V19H118V89Z" :fill="plate"/>
        <g v-for="x in [68,105]" :key="x"><use :href="bolt" :x="x" y="78"/><use :href="bolt" :x="x" y="32"/></g>
      </g>
    </g>
    <g v-else-if="kind === 'crane_rail_attachment'">
      <path d="M18 63H162V77H99V104H81V77H18Z"/>
      <path d="M55 63V54L82 45V28H69V12H111V28H98V45L125 54V63Z" :fill="plate"/>
      <path d="M28 60V47H63V55H48V60ZM152 60V47H117V55H132V60Z" fill="#ffbb20"/>
      <path d="M38 36V89M142 36V89" stroke-width="6"/>
      <use :href="bolt" x="38" y="43"/><use :href="bolt" x="142" y="43"/>
    </g>
    <g v-else-if="kind === 'hanger_connection'">
      <path d="M12 10H168V43H12ZM12 34H168V43H12Z"/>
      <path d="M68 43H112V65Q90 90 68 65Z" :fill="plate"/>
      <path d="M90 63V104" stroke-width="10"/>
      <circle cx="90" cy="61" r="12" fill="#ffc13c"/><circle cx="90" cy="61" r="5"/>
    </g>
    <g v-else-if="kind === 'purlin_girt_cleat'">
      <path d="M14 74H166V85H96V104H84V85H14Z"/>
      <path d="M37 28V15H88V69H144V55" stroke-width="8" fill="none"/>
      <path d="M49 74V65H70V31H84V74Z" :fill="plate"/>
      <use :href="bolt" x="77" y="43"/><use :href="bolt" x="77" y="59"/>
    </g>
    <g v-else>
      <use :href="column"/>
      <template v-if="kind === 'support_bracket'">
        <path d="M57 35H161V48H57ZM57 48H144L57 94Z"/>
        <path d="M57 23H76V97H57Z" :fill="plate"/>
        <use :href="bolt" x="66" y="33"/><use :href="bolt" x="66" y="84"/>
      </template>
      <template v-else-if="kind === 'facade_attachment'">
        <path d="M133 8H158V103H133Z" :fill="plate"/>
        <path d="M57 31H72V56H121V35H133V69H57Z"/>
        <use :href="bolt" x="65" y="43"/><use :href="bolt" x="126" y="47"/>
      </template>
      <template v-else-if="kind === 'rbs'">
        <!-- Plan view of the reduced flange width. -->
        <path d="M56 23H82Q113 55 144 23H169V89H144Q113 57 82 89H56Z"/>
        <path d="M82 23Q113 55 144 23M82 89Q113 57 144 89" stroke="#ffc03b" stroke-width="5" fill="none"/>
        <path d="M60 56H169" stroke="#d4e4f0" stroke-dasharray="7 5"/>
      </template>
      <template v-else>
        <use :href="beam" :transform="kind==='haunched_frame_joint' ? 'rotate(-10 67 34)' : undefined"/>
        <g v-if="kind === 'single_angle_shear' || kind === 'double_angle_shear'">
          <path d="M47 37H64V43H96V70H64V76H47Z" :fill="plate"/>
          <path d="M64 38V76"/>
          <use :href="bolt" x="55" y="47"/><use :href="bolt" x="55" y="65"/><use :href="bolt" x="81" y="56"/>
          <path v-if="kind==='double_angle_shear'" d="M39 29H68V37H47V76H39Z" fill="#efaa22"/>
        </g>
        <g v-else-if="kind.endsWith('_seat')">
          <path d="M56 78H115V88H67V101H56Z" :fill="plate"/>
          <path v-if="kind==='stiffened_seat'" d="M67 88H106L67 103Z" fill="#ecaa2b"/>
          <use :href="bolt" x="62" y="94"/>
        </g>
        <g v-else-if="kind.endsWith('_end_plate')">
          <rect x="56" :y="kind==='extended_end_plate'? 9 : kind==='flush_end_plate'? 34 : 41" width="15"
            :height="kind==='extended_end_plate'? 94 : kind==='flush_end_plate'? 44 : 30" :fill="plate"/>
          <g v-for="y in (kind==='extended_end_plate'?[19,47,65,93]:[48,64])" :key="y">
            <path :d="'M43 '+y+'h39'" stroke-width="5"/><use :href="bolt" x="77" :y="y"/>
          </g>
        </g>
        <g v-else-if="kind.endsWith('_flange_plate')">
          <path d="M56 22H134V34H56ZM56 78H134V90H56Z" :fill="plate"/>
          <g v-if="kind==='bolted_flange_plate'">
            <g v-for="x in [79,101,123]" :key="x"><use :href="bolt" :x="x" y="26"/><use :href="bolt" :x="x" y="86"/></g>
          </g>
          <path v-else d="M69 34H134M69 78H134" stroke="#ffb32a" stroke-width="5" stroke-dasharray="6 2"/>
        </g>
        <g v-else-if="['double_tee_moment','partially_restrained','flange_angle_moment'].includes(kind)">
          <g v-for="side in [1,-1]" :key="side" :transform="side===1?'':'translate(0 112) scale(1 -1)'">
            <path :d="kind==='double_tee_moment'?'M56 6H67V24H122V34H67V50H56Z':'M56 8H67V24H111V34H56Z'" :fill="plate"/>
            <use :href="bolt" x="61" y="16"/><use :href="bolt" x="94" y="29"/>
          </g>
          <path v-if="kind==='partially_restrained'" d="M56 41H92V71H56Z" fill="#ffc449"/>
        </g>
        <path v-else-if="kind==='haunched_frame_joint'" d="M56 32H67L75 77L147 64L56 103Z" :fill="plate"/>
        <g v-else-if="kind==='special_moment_system'">
          <path d="M47 17H132L97 55L132 95H47Z" :fill="plate"/>
          <g v-for="x in [60,88]" :key="x"><use :href="bolt" :x="x" y="30"/><use :href="bolt" :x="x" y="82"/></g>
        </g>
        <g v-else-if="kind==='direct_welded_moment' || kind==='wuf_w' || kind==='slotted_web'">
          <path d="M56 33H68V79H56Z"/>
          <path d="M57 23L73 34H57ZM57 89L73 78H57Z" fill="#ffbc32"/>
          <path v-if="kind==='wuf_w'" d="M60 40L67 45L60 50L67 55L60 60L67 65L60 70" stroke="#ffbc32" fill="none" stroke-width="5"/>
          <path v-if="kind==='slotted_web'" d="M66 43H128M66 69H128" stroke="#f3f6fa" stroke-width="6" stroke-linecap="round"/>
        </g>
        <g v-else>
          <path d="M56 39H101V73H56Z" :fill="plate"/>
          <use :href="bolt" x="86" y="48"/><use :href="bolt" x="86" y="64"/>
          <path d="M59 39V73" stroke="#ffba2d" stroke-width="4"/>
        </g>
      </template>
    </g>
  </g>
</template>
