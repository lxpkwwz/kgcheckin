(function() {
  var style = getComputedStyle(document.documentElement);
  var accent = style.getPropertyValue('--accent').trim();
  var accent2 = style.getPropertyValue('--accent2').trim();
  var ink = style.getPropertyValue('--ink').trim();
  var muted = style.getPropertyValue('--muted').trim();
  var rule = style.getPropertyValue('--rule').trim();
  var bg2 = style.getPropertyValue('--bg2').trim();

  // --- Chart: 解密产物大小分布 ---
  var sizeEl = document.getElementById('chart-sizes');
  if (sizeEl) {
    var chart1 = echarts.init(sizeEl, null, { renderer: 'svg' });
    chart1.setOption({
      animation: false,
      tooltip: {
        appendToBody: true,
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: function(p) {
          var d = p[0];
          return d.name + '<br/>' + d.value.toLocaleString() + ' 字节';
        }
      },
      grid: { left: 90, right: 40, top: 20, bottom: 30 },
      xAxis: {
        type: 'log',
        logBase: 10,
        axisLabel: { color: muted, formatter: function(v){ return v >= 1000 ? (v/1000)+'K' : v; } },
        splitLine: { lineStyle: { color: rule } },
        axisLine: { lineStyle: { color: rule } }
      },
      yAxis: {
        type: 'category',
        data: ['libtpms.bin (校验表)', 'libtbox.so (crypt)', 'libcanbus.so (rust)', 'classes.dex (主DEX)'],
        axisLabel: { color: ink },
        axisLine: { lineStyle: { color: rule } }
      },
      series: [{
        type: 'bar',
        data: [6144, 43952, 349040, 604764],
        itemStyle: { color: accent, borderRadius: [0, 4, 4, 0] },
        barWidth: '55%',
        label: {
          show: true, position: 'right', color: muted,
          formatter: function(p){ return p.value.toLocaleString() + ' B'; }
        }
      }]
    });
    window.addEventListener('resize', function() { chart1.resize(); });
  }

  // --- Chart: 风险维度评估 ---
  var riskEl = document.getElementById('chart-risk');
  if (riskEl) {
    var chart2 = echarts.init(riskEl, null, { renderer: 'svg' });
    chart2.setOption({
      animation: false,
      tooltip: { appendToBody: true },
      radar: {
        indicator: [
          { name: '凭据敏感度', max: 10 },
          { name: '可审计性(反向)', max: 10 },
          { name: '本地存储风险', max: 10 },
          { name: '分发/更新风险', max: 10 },
          { name: '来源可信度(反向)', max: 10 },
          { name: '隐私外发', max: 10 }
        ],
        radius: '68%',
        axisName: { color: ink, fontSize: 13 },
        splitLine: { lineStyle: { color: rule } },
        splitArea: { areaStyle: { color: [bg2, 'transparent'] } },
        axisLine: { lineStyle: { color: rule } }
      },
      series: [{
        type: 'radar',
        data: [{
          value: [10, 9, 8, 8, 7, 3],
          name: '风险评分',
          areaStyle: { color: accent2 + '33' },
          lineStyle: { color: accent2, width: 2 },
          itemStyle: { color: accent2 },
          label: { show: true, color: accent2, formatter: '{c}' }
        }]
      }]
    });
    window.addEventListener('resize', function() { chart2.resize(); });
  }
})();
