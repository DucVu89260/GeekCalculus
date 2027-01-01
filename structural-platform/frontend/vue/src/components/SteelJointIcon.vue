<script setup>
import { useId } from 'vue'

defineProps({ kind: { type: String, required: true } })
const uid = useId()
const steel = '#466c93'
const plate = '#9ec4e6'
const bolt = '#' + uid + '-bolt'
const column = '#' + uid + '-column'
const beam = '#' + uid + '-beam'
const tube = '#' + uid + '-tube'
</script>

<template>
  <!-- Schematic elevations and plan views for the connection picker only. -->
  <g stroke="#0d2949" stroke-width="3.2" stroke-linejoin="round" :fill="steel">
    <defs>
      <g :id="uid+'-bolt'">
        <path d="M-6 0L-3-5.2H3L6 0L3 5.2H-3Z" fill="#ffbf0b" stroke-width="2.4"/>
      </g>
      <g :id="uid+'-column'">
        <path d="M8 100L16 94H62L54 100Z" :fill="plate"/>
        <path d="M8 100H54V105H8Z" fill="#678eb4"/>
        <path d="M54 100L62 94V99L54 105Z" fill="#193955"/>
        <path d="M15 15H48V98H15Z" fill="#395e84"/>
        <path d="M48 15L56 9V92L48 98Z" fill="#193955"/>
        <path d="M41 15H48V99H41Z" fill="#779ec2"/>
        <path d="M8 12L16 6H62L54 12Z" :fill="plate"/>
        <path d="M8 12H54V17H8Z" fill="#678eb4"/>
        <path d="M54 12L62 6V11L54 17Z" fill="#193955"/>
      </g>
      <g :id="uid+'-beam'">
        <path d="M62 72L71 65H171L162 72Z" :fill="plate"/>
        <path d="M62 72H162V78H62Z" fill="#678eb4"/>
        <path d="M162 72L171 65V71L162 78Z" fill="#193955"/>
        <path d="M62 37H164V67H62Z"/>
        <path d="M62 34L71 27H171L162 34Z" :fill="plate"/>
        <path d="M62 34H162V40H62Z" fill="#678eb4"/>
        <path d="M162 34L171 27V33L162 40Z" fill="#193955"/>
      </g>
      <g :id="uid+'-tube'">
        <path d="M13 68L24 60H168L157 68Z" :fill="plate"/>
        <path d="M13 68H157V96H13Z"/>
        <path d="M157 68L168 60V88L157 96Z" fill="#7596b5"/>
        <path d="M160 71L165 67V85L160 89Z" fill="#132840"/>
      </g>
    </defs>

    <g v-if="kind === 'bolt_group' || kind === 'weld_group'">
      <use :href="column"/>
      <g v-if="kind === 'bolt_group'">
        <path d="M74 45H157L74 91Z" fill="#597fa6"/>
        <path d="M74 39L81 33H171L164 39Z" :fill="plate"/>
        <path d="M74 39H164V45H74Z"/>
        <path d="M164 39L171 33V39L164 45Z" fill="#193955"/>
        <path d="M79 30L85 26V86L79 90Z" fill="#193955"/>
        <path d="M46 30L52 26H85L79 30ZM46 30H79V90H46Z" :fill="plate"/>
        <g v-for="y in [40,60,80]" :key="y">
          <use :href="bolt" x="55" :y="y"/>
          <use :href="bolt" x="70" :y="y"/>
        </g>
      </g>
      <g v-else>
        <use :href="beam" transform="translate(-13 6) scale(1.07 1)"/>
        <path d="M68 34H55Q49 34 49 40V78Q49 84 55 84H68" fill="none" stroke-width="8" stroke-linecap="round"/>
        <path d="M68 34H55Q49 34 49 40V78Q49 84 55 84H68" fill="none" stroke="#ffbf0b" stroke-width="5.5" stroke-dasharray="1 3" stroke-linecap="round"/>
      </g>
      <path d="M154 5H158V22H162L156 33L150 22H154Z" stroke="none" fill="#eb493c"/>
    </g>

    <g v-else-if="kind.endsWith('_splice')" :transform="kind.includes('column') ? 'translate(90 56) rotate(90) scale(.64 1) translate(-90 -56)' : undefined">
      <template v-if="kind === 'hss_splice'">
        <use :href="tube" y="-23"/>
        <path d="M79 26H90V91H79ZM90 26H101V91H90Z" :fill="plate"/>
        <path d="M66 33H114M66 84H114" stroke-width="6"/>
        <path d="M70 26V40M110 26V40M70 77V91M110 77V91" stroke="#ffbf0b" stroke-width="7"/>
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
        <path v-else d="M85 24V80" stroke-linecap="round" stroke-dasharray="1 3" fill="none" stroke="#ffbf0b" stroke-width="6"/>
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
      <circle cx="90" cy="56" r="17" fill="#ffbf0b"/><circle cx="90" cy="56" r="9" :fill="plate"/>
    </g>
    <g v-else-if="kind === 'cross_brace'">
      <path d="M22 94L158 18M22 18L158 94" stroke-width="19"/>
      <path d="M22 94L158 18M22 18L158 94" stroke="#678eb4" stroke-width="12"/>
      <path d="M61 34H119V78H61Z" :fill="plate"/>
      <g v-for="x in [71,109]" :key="x"><use :href="bolt" :x="x" y="45"/><use :href="bolt" :x="x" y="67"/></g>
    </g>
    <g v-else-if="kind === 'truss_node'">
      <path d="M12 85H168M33 12L90 85L147 12M90 85V7" fill="none" stroke-width="19"/>
      <path d="M13 84H167M34 13L90 85L146 13M90 85V7" stroke="#678eb4" stroke-width="12" fill="none"/>
      <path d="M46 85V64L73 32H107L134 64V85Z" :fill="plate"/>
      <use v-for="x in [58,90,122]" :key="x" :href="bolt" :x="x" y="76"/>
      <use :href="bolt" x="72" y="52"/><use :href="bolt" x="108" y="52"/><use :href="bolt" x="90" y="42"/>
    </g>
    <g v-else-if="kind === 'brace_gusset' || kind === 'hss_slotted_gusset'">
      <path d="M18 9H43V78H167V101H18Z"/>
      <path d="M43 78V28H76L113 59V78Z" :fill="plate"/>
      <g transform="translate(65 64) rotate(-21) scale(.94 1)">
        <path v-if="kind === 'brace_gusset'" d="M-6-11H109V11H-6ZM-6-11H109V-6H-6Z"/>
        <path v-else d="M12-17H109V17H12V5H54V-5H12ZM12-17L20-23H117L109-17Z"/>
        <template v-if="kind === 'brace_gusset'"><use :href="bolt" x="4"/><use :href="bolt" x="21"/></template>
        <path v-else d="M12-5H54V5H12" fill="#ffbf0b"/>
      </g>
    </g>
    <g v-else-if="kind.startsWith('hss_')">
      <use :href="tube" :y="kind === 'hss_x' ? -25 : 0"/>
      <template v-if="kind === 'hss_t_y' || kind === 'hss_x'">
        <g :transform="kind === 'hss_x' ? 'translate(0 2) scale(1 .59)' : undefined">
          <path d="M70 10H99V67H70ZM99 10L109 5V60L99 67Z"/>
        <path d="M70 10L80 5H109L99 10Z" :fill="plate"/>
        </g>
        <path v-if="kind === 'hss_x'" d="M70 71H99V103H70ZM99 71L109 64V96L99 103Z"/>
        <path :d="kind==='hss_x' ? 'M64 41H105M64 72H105' : 'M65 66H104'" stroke="#ffbf0b" stroke-width="5"/>
      </template>
      <g v-else-if="kind === 'hss_k_n'">
        <path d="M17 14H48L87 66H56ZM93 66L132 14H163L124 66Z"/>
        <path d="M17 14L26 8H57L48 14ZM132 14L141 8H172L163 14Z" :fill="plate"/>
        <path d="M56 66H85M95 66H124" stroke="#ffbf0b" stroke-width="5"/>
      </g>
      <path v-else-if="kind === 'hss_longitudinal_plate'" d="M38 64V23H132V64ZM38 23L46 17H140L132 23Z" :fill="plate"/>
      <path v-else-if="kind === 'hss_transverse_plate'" d="M71 70V22L102 9V58ZM71 22V70H81V22L112 9H102Z" :fill="plate"/>
      <g v-else-if="kind === 'hss_through_plate'">
        <path d="M75 14H95V104H75ZM95 14L106 7V97L95 104Z" :fill="plate"/>
        <path d="M73 65H97L106 59M73 97H97" stroke="#ffbf0b" stroke-width="5"/>
      </g>
      <g v-else>
        <path d="M55 89V19H118V89Z" :fill="plate"/>
        <g v-for="x in [68,105]" :key="x"><use :href="bolt" :x="x" y="78"/><use :href="bolt" :x="x" y="32"/></g>
      </g>
      <path v-if="kind === 'hss_longitudinal_plate'" d="M38 64H132" stroke="#ffbf0b" stroke-width="5"/>
      <path v-if="kind === 'hss_transverse_plate'" d="M75 70L106 58" stroke="#ffbf0b" stroke-width="5"/>
    </g>
    <g v-else-if="kind === 'crane_rail_attachment'">
      <path d="M18 63H162V77H99V104H81V77H18Z"/>
      <path d="M55 63V54L82 45V28H69V12H111V28H98V45L125 54V63Z" :fill="plate"/>
      <path d="M28 60V47H63V55H48V60ZM152 60V47H117V55H132V60Z" fill="#ffbf0b"/>
      <path d="M38 36V89M142 36V89" stroke-width="6"/>
      <use :href="bolt" x="38" y="43"/><use :href="bolt" x="142" y="43"/>
    </g>
    <g v-else-if="kind === 'hanger_connection'">
      <path d="M12 13H168V43H12ZM12 34H168V43H12ZM12 13L21 6H177L168 13Z"/>
      <path d="M68 43H112V65Q90 90 68 65Z" :fill="plate"/>
      <path d="M90 63V104" stroke-width="10"/>
      <circle cx="90" cy="61" r="12" fill="#ffbf0b"/><circle cx="90" cy="61" r="5"/>
    </g>
    <g v-else-if="kind === 'purlin_girt_cleat'">
      <path d="M14 74H166V85H96V104H84V85H14Z"/>
      <path d="M37 28V15H88V69H144V55" stroke-width="8" fill="none"/>
      <path d="M49 74V65H70V31H84V74Z" :fill="plate"/>
      <use :href="bolt" x="77" y="43"/><use :href="bolt" x="77" y="59"/>
    </g>
    <g v-else>
      <use :href="column"/>
      <path v-if="kind.endsWith('_seat') || kind === 'support_bracket' || kind === 'shear_tab'"
        d="M148 4H152V17H156L150 27L144 17H148Z" fill="#eb493c" stroke="none"/>
      <template v-if="kind === 'support_bracket'">
        <path d="M57 40H161V48H57ZM57 48H144L57 94Z"/>
        <path d="M57 40L66 33H170L161 40Z" :fill="plate"/>
        <path d="M57 23H76V97H57Z" :fill="plate"/>
        <use :href="bolt" x="66" y="33"/><use :href="bolt" x="66" y="84"/>
      </template>
      <template v-else-if="kind === 'facade_attachment'">
        <path d="M133 12L141 6H166L158 12ZM133 12H158V103H133Z" :fill="plate"/>
        <path d="M158 12L166 6V97L158 103Z"/>
        <path d="M57 31H72V56H121V35H133V69H57Z"/>
        <use :href="bolt" x="65" y="43"/><use :href="bolt" x="126" y="47"/>
      </template>
      <template v-else-if="kind === 'rbs'">
        <!-- Plan view of the reduced flange width. -->
        <path d="M56 23H82Q113 55 144 23H169V89H144Q113 57 82 89H56Z"/>
        <path d="M82 23Q113 55 144 23M82 89Q113 57 144 89" stroke="#ffbf0b" stroke-width="5" fill="none"/>
        <path d="M60 56H169" stroke="#d4e4f0" stroke-dasharray="7 5"/>
      </template>
      <template v-else>
        <use :href="beam" :transform="kind==='haunched_frame_joint' ? 'rotate(-10 67 34)' : undefined"/>
        <g v-if="kind === 'single_angle_shear' || kind === 'double_angle_shear'">
          <path d="M47 37H64V43H96V70H64V76H47Z" :fill="plate"/>
          <path d="M64 38V76"/>
          <use :href="bolt" x="55" y="47"/><use :href="bolt" x="55" y="65"/><use :href="bolt" x="81" y="56"/>
          <path v-if="kind==='double_angle_shear'" d="M39 29H68V37H47V76H39Z" fill="#ffbf0b"/>
        </g>
        <g v-else-if="kind.endsWith('_seat')">
          <path d="M56 78H115V88H67V101H56Z" :fill="plate"/>
          <path v-if="kind==='stiffened_seat'" d="M67 88H106L67 103Z" fill="#ffbf0b"/>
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
          <path v-else d="M69 34H134M69 78H134" stroke="#ffbf0b" stroke-width="5" stroke-dasharray="1 3" stroke-linecap="round"/>
        </g>
        <g v-else-if="['double_tee_moment','partially_restrained','flange_angle_moment'].includes(kind)">
          <g v-for="side in [1,-1]" :key="side" :transform="side===1?'':'translate(0 112) scale(1 -1)'">
            <path :d="kind==='double_tee_moment'?'M56 6H67V24H122V34H67V50H56Z':'M56 8H67V24H111V34H56Z'" :fill="plate"/>
            <use :href="bolt" x="61" y="16"/><use :href="bolt" x="94" y="29"/>
          </g>
          <g v-if="kind==='partially_restrained'">
            <path d="M56 41H96V71H56Z" :fill="plate"/>
            <use :href="bolt" x="76" y="49"/><use :href="bolt" x="76" y="63"/>
          </g>
        </g>
        <g v-else-if="kind==='haunched_frame_joint'">
          <path d="M56 32H67L75 77L147 64L56 103Z" :fill="plate"/>
          <path d="M59 34V99" stroke="#ffbf0b" stroke-width="5"/>
        </g>
        <g v-else-if="kind==='special_moment_system'">
          <path d="M47 17H132L97 55L132 95H47Z" :fill="plate"/>
          <g v-for="x in [60,88]" :key="x"><use :href="bolt" :x="x" y="30"/><use :href="bolt" :x="x" y="82"/></g>
        </g>
        <g v-else-if="kind==='direct_welded_moment' || kind==='wuf_w' || kind==='slotted_web'">
          <path d="M56 33H68V79H56Z"/>
          <path d="M57 23L73 34H57ZM57 89L73 78H57Z" fill="#ffbf0b"/>
          <path v-if="kind==='wuf_w'" d="M62 40V72" stroke-linecap="round" stroke-dasharray="1 3" stroke="#ffbf0b" fill="none" stroke-width="5"/>
          <path v-if="kind==='slotted_web'" d="M66 43H128M66 69H128" stroke="#f3f6fa" stroke-width="6" stroke-linecap="round"/>
        </g>
        <g v-else>
          <path d="M56 39H101V73H56Z" :fill="plate"/>
          <use :href="bolt" x="86" y="48"/><use :href="bolt" x="86" y="64"/>
          <path d="M59 39V73" stroke="#ffbf0b" stroke-width="4"/>
        </g>
      </template>
    </g>
  </g>
</template>
