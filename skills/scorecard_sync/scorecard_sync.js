#!/usr/bin/env node

/**
 * scorecard_sync - College Scorecard API Ingestion
 * 
 * Fetches institution data from the U.S. Department of Education's
 * College Scorecard API, normalizes it, and stores with provenance.
 * 
 * Usage: node scorecard_sync.js [state=XX] [year=YYYY]
 */

const fs = require('fs');
const path = require('path');
const axios = require('axios');

// === CONFIG ===
const API_BASE = 'https://api.data.gov/ed/collegescorecard/v1/schools';
const API_KEY = process.env.COLLEGE_SCORECARD_API_KEY;
const DATA_DIR = process.env.DATA_OUTPUT_DIR || path.join(__dirname, '../data');

// Default fields to fetch (most useful for MVP)
const FIELDS = [
  'id',
  'school.name',
  'school.city',
  'school.state',
  'school.lat',
  'school.lon',
  'school.school_url',
  'school.institution_type',
  'school.operating',
  'latest.student.enrollment.undergrad_total',
  'latest.cost.attendance.academic_year',
  'latest.cost.attendance.tuition_in_state',
  'latest.cost.attendance.tuition_out_of_state',
  'latest.cost.net_price.public.by_income_level.0_30000',
  'latest.cost.net_price.public.by_income_level.30001_48000',
  'latest.cost.net_price.public.by_income_level.48001_75000',
  'latest.cost.net_price.public.by_income_level.75001_110000',
  'latest.cost.net_price.private.by_income_level.0_30000',
  'latest.cost.net_price.private.by_income_level.30001_48000',
  'latest.cost.net_price.private.by_income_level.48001_75000',
  'latest.cost.net_price.private.by_income_level.75001_110000',
  'latest.admissions.admission_rates.overall',
  'latest.admissions.admission_rates.hover',
  'latest.completion.completion_rate.4_year',
  'latest.completion.completion_rate.6_year',
  'latest.earnings.10_yrs_after_entry.median',
  'latest.earnings.6_yrs_after_entry.median',
  'latest.accreditation.accreditor',
  'latest.accreditation.accreditation_type',
  'latest.repayments.loan_default_rate',
  'latest.repayments.loan_repayment_rate',
  'latest.aid.median_debt.completers.overall',
  'latest.size.latest.student_count',
].join(',');

// === HELPERS ===

function log(msg) {
  console.log(`[${new Date().toISOString()}] ${msg}`);
}

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

async function fetchSchools(state = null, page = 1, perPage = 100) {
  const params = {
    api_key: API_KEY,
    fields: FIELDS,
    page: page,
    per_page: perPage,
  };
  
  if (state) {
    params['school.state'] = state;
  }
  
  const response = await axios.get(API_BASE, { params });
  return response.data;
}

function normalizeInstitution(raw) {
  const s = raw;
  
  // Build canonical institution record
  const institution = {
    institution_id: s.id || null,
    name: s['school.name'] || null,
    city: s['school.city'] || null,
    state: s['school.state'] || null,
    lat: s['school.lat'] || null,
    lon: s['school.lon'] || null,
    url: s['school.school_url'] || null,
    institution_type: s['school.institution_type'] || null,
    operating: s['school.operating'] ?? true,
    
    enrollment: {
      undergrad_total: s['latest.student.enrollment.undergrad_total'] || null,
    },
    
    cost: {
      academic_year: s['latest.cost.attendance.academic_year'] || null,
      tuition_in_state: s['latest.cost.attendance.tuition_in_state'] || null,
      tuition_out_of_state: s['latest.cost.attendance.tuition_out_of_state'] || null,
      net_price_public: {
        '0_30000': s['latest.cost.net_price.public.by_income_level.0_30000'] || null,
        '30001_48000': s['latest.cost.net_price.public.by_income_level.30001_48000'] || null,
        '48001_75000': s['latest.cost.net_price.public.by_income_level.48001_75000'] || null,
        '75001_110000': s['latest.cost.net_price.public.by_income_level.75001_110000'] || null,
      },
      net_price_private: {
        '0_30000': s['latest.cost.net_price.private.by_income_level.0_30000'] || null,
        '30001_48000': s['latest.cost.net_price.private.by_income_level.30001_48000'] || null,
        '48001_75000': s['latest.cost.net_price.private.by_income_level.48001_75000'] || null,
        '75001_110000': s['latest.cost.net_price.private.by_income_level.75001_110000'] || null,
      },
    },
    
    admissions: {
      admission_rate_overall: s['latest.admissions.admission_rates.overall'] || null,
      admission_rate_hover: s['latest.admissions.admission_rates.hover'] || null,
    },
    
    completion: {
      completion_rate_4_year: s['latest.completion.completion_rate.4_year'] || null,
      completion_rate_6_year: s['latest.completion.completion_rate.6_year'] || null,
    },
    
    earnings: {
      median_6_yrs: s['latest.earnings.6_yrs_after_entry.median'] || null,
      median_10_yrs: s['latest.earnings.10_yrs_after_entry.median'] || null,
    },
    
    accreditation: {
      accreditor: s['latest.accreditation.accreditor'] || null,
      type: s['latest.accreditation.accreditation_type'] || null,
    },
    
    loan_stats: {
      default_rate: s['latest.repayments.loan_default_rate'] || null,
      repayment_rate: s['latest.repayments.loan_repayment_rate'] || null,
      median_debt: s['latest.aid.median_debt.completers.overall'] || null,
    },
  };
  
  return institution;
}

function validateRecord(record) {
  const issues = [];
  
  // Required fields check
  if (!record.name) issues.push('Missing name');
  if (!record.institution_id) issues.push('Missing institution_id');
  if (!record.state) issues.push('Missing state');
  
  // Numeric range checks
  if (record.cost?.academic_year && (record.cost.academic_year < 0 || record.cost.academic_year > 100000)) {
    issues.push('Academic year cost out of range');
  }
  if (record.admissions?.admission_rate_overall && (record.admissions.admission_rate_overall < 0 || record.admissions.admission_rate_overall > 1)) {
    issues.push('Admission rate out of range (0-1)');
  }
  
  return issues;
}

// === MAIN ===

async function run(args = {}) {
  const { state = null, year = 2024 } = args;
  
  log(`Starting Scorecard sync for ${year}${state ? ` (state: ${state})` : ''}`);
  
  if (!API_KEY) {
    log('ERROR: COLLEGE_SCORECARD_API_KEY not set');
    process.exit(1);
  }
  
  // Setup directories
  const rawDir = path.join(DATA_DIR, 'raw', 'scorecard', String(year));
  const normDir = path.join(DATA_DIR, 'normalized', 'institutions');
  const reportDir = path.join(DATA_DIR, 'reports');
  
  ensureDir(rawDir);
  ensureDir(normDir);
  ensureDir(reportDir);
  
  const startTime = Date.now();
  let totalFetched = 0;
  let successCount = 0;
  let failCount = 0;
  const errors = [];
  const qaIssues = [];
  
  try {
    // Fetch first page to get total count
    log('Fetching first page...');
    const firstPage = await fetchSchools(state, 1);
    const totalSchools = firstPage.metadata.total;
    const totalPages = Math.ceil(totalSchools / 100);
    
    log(`Total institutions: ${totalSchools}, pages: ${totalPages}`);
    
    // Process all pages
    for (let page = 1; page <= totalPages; page++) {
      log(`Fetching page ${page}/${totalPages}...`);
      
      try {
        const data = await fetchSchools(state, page);
        
        if (data.results && data.results.length > 0) {
          // Save raw page
          const rawFile = path.join(rawDir, `page_${page}.json`);
          fs.writeFileSync(rawFile, JSON.stringify(data, null, 2));
          
          // Normalize each institution
          for (const raw of data.results) {
            totalFetched++;
            
            try {
              const normalized = normalizeInstitution(raw);
              
              // Validate
              const issues = validateRecord(normalized);
              if (issues.length > 0) {
                qaIssues.push({
                  id: normalized.institution_id,
                  name: normalized.name,
                  issues
                });
              }
              
              // Skip if missing critical fields
              if (!normalized.name || !normalized.institution_id) {
                failCount++;
                continue;
              }
              
              // Add provenance
              const record = {
                ...normalized,
                provenance: {
                  source: 'College Scorecard API',
                  source_url: API_BASE,
                  retrieved_at: new Date().toISOString(),
                  data_year: year,
                  field_level: 'institution',
                  confidence: 'high'
                }
              };
              
              // Save normalized record
              const normFile = path.join(normDir, `${normalized.institution_id}.json`);
              fs.writeFileSync(normFile, JSON.stringify(record, null, 2));
              
              successCount++;
              
            } catch (err) {
              failCount++;
              errors.push({ id: raw.id, error: err.message });
            }
          }
        }
        
      } catch (err) {
        log(`ERROR on page ${page}: ${err.message}`);
        errors.push({ page, error: err.message });
      }
    }
    
    // Generate report
    const report = {
      date: new Date().toISOString(),
      api: 'College Scorecard API v1',
      year,
      state,
      total_fetched: totalFetched,
      successfully_normalized: successCount,
      failed: failCount,
      duration_seconds: (Date.now() - startTime) / 1000,
      qa_issues: qaIssues.length,
      qa_sample: qaIssues.slice(0, 10),
      errors: errors.slice(0, 10),
      next_refresh: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
    };
    
    const reportFile = path.join(reportDir, `sync_report_${new Date().toISOString().split('T')[0]}.json`);
    fs.writeFileSync(reportFile, JSON.stringify(report, null, 2));
    
    log(`=== Sync Complete ===`);
    log(`Total: ${totalFetched}, Success: ${successCount}, Failed: ${failCount}`);
    log(`QA Issues: ${qaIssues.length}`);
    log(`Report: ${reportFile}`);
    
    return report;
    
  } catch (err) {
    log(`FATAL ERROR: ${err.message}`);
    process.exit(1);
  }
}

// CLI
if (require.main === module) {
  const args = {};
  process.argv.slice(2).forEach(arg => {
    if (arg.startsWith('state=')) args.state = arg.split('=')[1];
    if (arg.startsWith('year=')) args.year = parseInt(arg.split('=')[1]);
  });
  run(args);
}

module.exports = { run, normalizeInstitution, validateRecord };
