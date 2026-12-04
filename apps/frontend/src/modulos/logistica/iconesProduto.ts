export function identificarProduto(descricao:unknown){
 const texto=String(descricao??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
 if(/CASSETE|CASSETTE/.test(texto))return {emoji:'❄️',tipo:'Cassete',modelo:'cassete'};
 if(/CONDENSADOR|CHILLER|UNIDADE EXTERNA/.test(texto))return {emoji:'🧊',tipo:'Unidade externa',modelo:'condensadora'};
 if(/PISO.?TETO|PISO TETO|FANCOIL|FAN COIL/.test(texto))return {emoji:'❄️',tipo:'Piso/teto ou fancoil',modelo:'piso'};
 if(/DUTO|DUTAD|TROCADOR/.test(texto))return {emoji:'🌬️',tipo:'Duto ou trocador',modelo:'duto'};
 if(/EVAPORADOR|FANCOLETE|HI.?WALL|SPLIT|CORTINA DE AR/.test(texto))return {emoji:'❄️',tipo:'Unidade interna',modelo:'split'};
 if(/VENTILADOR|EXAUSTOR|HELIC[EO]/.test(texto))return {emoji:'🌀',tipo:'Ventilação',modelo:'ventilador'};
 if(/PLACA|ELETR|CABO|INVERSOR/.test(texto))return {emoji:'🔌',tipo:'Componente elétrico',modelo:'componente'};
 if(/KIT|CAIXA|CONJUNTO/.test(texto))return {emoji:'📦',tipo:'Kit ou conjunto',modelo:'caixa'};
 if(/VALVULA|TUBO|FILTRO|SUPORTE|BOMBA|COMPRESSOR/.test(texto))return {emoji:'🔧',tipo:'Peça ou acessório',modelo:'componente'};
 return {emoji:'📦',tipo:'Produto',modelo:'caixa'};
}
