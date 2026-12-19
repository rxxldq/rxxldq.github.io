import { VALUATION, footballField, MERGER, merger, CAPITAL, capitalCurve, capitalStructure } from './model.js';
import { $, drawing } from './ui.js';
import { footballChart, epsChart, valueCurve } from './charts.js';

drawing($('preview-valuation'), width => footballChart(width, footballField(VALUATION), VALUATION.price));
drawing($('preview-merger'), width => epsChart(width, merger(MERGER).years));
drawing($('preview-capital'), width => valueCurve(width, capitalCurve(CAPITAL), capitalStructure(CAPITAL)));
