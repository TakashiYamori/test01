(function () {
  'use strict';

  const SYSTEM_DEFINITION_MASTER_APP_ID = 69;

  kintone.events.on('app.record.detail.show', function (event) {
    console.log(event);
    const { appId, recordId, record } = event;

    // ボタンを作成しスペースフィールドに追加
    const tableUpDateButton = document.createElement('button');
    tableUpDateButton.textContent = '計算';
    tableUpDateButton.id = 'table_update_button';
    kintone.app.record.getSpaceElement('table_update_button').append(tableUpDateButton);

    document.getElementById('table_update_button').addEventListener('click', async function () {
      // 情報詳細フィールド(テーブル)取得
      const infoTable = record['情報詳細'];

      // 情報詳細フィールドの値を在籍者のみに絞り込む
      const filteredInfoTableValue = infoTable.value.filter((row) => {
        const baseDate = record['集計基準日'].value;
        const dateOfEntry = row.value['入社日_就労'].value;
        const dateOfRetirement = row.value['退職日_就労'].value;
        if (!baseDate || !dateOfEntry) return false;
        return dateOfEntry <= baseDate && (baseDate <= dateOfRetirement || !dateOfRetirement);
      });
      console.log(filteredInfoTableValue);

      // 在籍者数
      const numberOfPeopleEnrolled = filteredInfoTableValue.length;
      console.log(numberOfPeopleEnrolled);

      // レコードを更新するためのパラメーターオブジェクト
      const params = {
        app: appId,
        id: recordId,
        record: {
          在籍者数: {
            value: numberOfPeopleEnrolled,
          },
          男女の平均継続勤続年数_社員種類別: {
            value: [],
          },
          男女の平均継続勤続年数_性別: {
            value: [],
          },
        },
      };

      // システム定義マスターのレコード番号1のレコードを取得
      const { record: systemDefinitionMasterRecord } = await kintone.api(kintone.api.url('/k/v1/record', true), 'GET', {
        app: SYSTEM_DEFINITION_MASTER_APP_ID,
        id: 1,
      });

      // 取得したシステム定義マスターの従業員区分フィールド(テーブル)取得
      const employeeClassificationTable = systemDefinitionMasterRecord['従業員区分'];

      // 男女の平均継続勤続年数（社員種類別）テーブルの形作成
      for (const row of employeeClassificationTable.value) {
        const rowObj = {
          value: {},
        };

        // 従業員区分
        const employeeClassification = row.value['従業員区分_名称'].value;
        rowObj.value['従業員区分_社員種類別'] = {
          value: employeeClassification,
        };
        // [男性]男性人数
        rowObj.value['男性_社員種類別'] = {
          value: filteredInfoTableValue.filter((row) => {
            return (
              // 性別が男で従業員区分コードが一致する
              row.value['性別_個人情報'].value.split('：')[1] === '男' &&
              row.value['従業員区分コード_異動・配属'].value.split('：')[1] === employeeClassification
            );
          }).length,
        };
        // [構成比](男性人数 / 在籍者数) * 100
        rowObj.value['構成比_男性_社員種類別'] = {
          value: (rowObj.value['男性_社員種類別'].value / numberOfPeopleEnrolled) * 100,
        };
        // [女性]女性人数
        rowObj.value['女性_社員種類別'] = {
          value: filteredInfoTableValue.filter((row) => {
            return (
              // 性別が女で従業員区分コードが一致する
              row.value['性別_個人情報'].value.split('：')[1] === '女' &&
              row.value['従業員区分コード_異動・配属'].value.split('：')[1] === employeeClassification
            );
          }).length,
        };
        // [構成比](女性人数 / 在籍者数) * 100
        rowObj.value['構成比_女性_社員種類別'] = {
          value: (rowObj.value['女性_社員種類別'].value / numberOfPeopleEnrolled) * 100,
        };
        // [小計]男性人数 + 女性人数
        rowObj.value['小計_社員種類別'] = {
          value: rowObj.value['男性_社員種類別'].value + rowObj.value['女性_社員種類別'].value,
        };
        // [構成比](小計 / 在籍者数) * 100
        rowObj.value['構成比_小計_社員種類別'] = {
          value: (rowObj.value['小計_社員種類別'].value / numberOfPeopleEnrolled) * 100,
        };
        // [男]男性人数
        rowObj.value['男_社員種類別'] = {
          value: rowObj.value['男性_社員種類別'].value || '',
        };
        // [女]女性人数
        rowObj.value['女_社員種類別'] = {
          value: rowObj.value['女性_社員種類別'].value || '',
        };
        // 従業員区分コードが一致する情報詳細フィールドの値に絞り込んだもの
        const filteredInfoTableValueByEmployeeClassification = filteredInfoTableValue.filter((row) => {
          // 従業員区分コードが一致する
          return row.value['従業員区分コード_異動・配属'].value.split('：')[1] === employeeClassification;
        });
        // 年齢ヶ月の合計
        const ageMonthTotal = filteredInfoTableValueByEmployeeClassification.reduce((total, row) => {
          const month = Number(row.value['ヶ月_個人情報'].value);
          if (!month) return total;
          return total + month;
        }, 0);
        // 年齢の合計
        const ageTotal = filteredInfoTableValueByEmployeeClassification.reduce((total, row) => {
          const age = Number(row.value['年齢_個人情報'].value);
          if (!age) return total;
          return total + age;
        }, 0);
        // [平均年齢] ((年齢ヶ月の合計 / 12) + 年齢合計) / 小計
        rowObj.value['平均年齢_社員種類別'] = {
          value: (ageMonthTotal / 12 + ageTotal) / rowObj.value['小計_社員種類別'].value,
        };
        // 勤続ヶ月の合計
        const continuousServiceMonthTotal = filteredInfoTableValueByEmployeeClassification.reduce((total, row) => {
          const month = Number(row.value['入社経過_月_就労'].value);
          if (!month) return total;
          return total + month;
        }, 0);
        // 勤続年の合計
        const continuousServiceYearTotal = filteredInfoTableValueByEmployeeClassification.reduce((total, row) => {
          const year = Number(row.value['入社経過_年_就労'].value);
          if (!year) return total;
          return total + year;
        }, 0);
        // [平均勤続年数] ((勤続ヶ月の合計 / 12) + 勤続年合計) / 小計
        rowObj.value['平均勤続年数_社員種類別'] = {
          value:
            (continuousServiceMonthTotal / 12 + continuousServiceYearTotal) / rowObj.value['小計_社員種類別'].value,
        };

        params.record['男女の平均継続勤続年数_社員種類別'].value.push(rowObj);
      }

      // 男女の平均継続勤続年数（性別）テーブルの形作成
      // 行
      for (const employeeClassification of [
        '男性',
        '構成比',
        '女性',
        '構成比',
        '合計',
        '構成比',
        '平均年齢',
        '平均勤続年数',
      ]) {
        const rowObj = {
          value: {},
        };

        rowObj.value['従業員区分_性別'] = {
          value: employeeClassification,
        };
        // 列
        for (const fieldCode of [
          '男_性別',
          '女_性別',
          '男性_性別',
          '構成比_男性_性別',
          '女性_性別',
          '構成比_女性_性別',
          '総合計_性別',
          '構成比_総合計_性別',
          '平均年齢_性別',
          '平均勤続年数_性別',
        ]) {
          rowObj.value[fieldCode] = {
            value: '',
          };
        }
        params.record['男女の平均継続勤続年数_性別'].value.push(rowObj);
      }
      // [男][男性] 男性人数
      params.record['男女の平均継続勤続年数_性別'].value[0].value['男_性別'].value = filteredInfoTableValue.filter(
        (row) => {
          // 性別が男で従業員区分コードが一致する
          return row.value['性別_個人情報'].value.split('：')[1] === '男';
        }
      ).length;
      // [男][構成比] (男性人数 / 在籍者数) * 100
      params.record['男女の平均継続勤続年数_性別'].value[1].value['男_性別'].value =
        (params.record['男女の平均継続勤続年数_性別'].value[0].value['男_性別'].value / numberOfPeopleEnrolled) * 100;
      // [男][女性] 0
      params.record['男女の平均継続勤続年数_性別'].value[2].value['男_性別'].value = '0';
      // [男][構成比] 0.0
      params.record['男女の平均継続勤続年数_性別'].value[3].value['男_性別'].value = '0.0';
      // [男][合計] 男性人数
      params.record['男女の平均継続勤続年数_性別'].value[4].value['男_性別'].value =
        params.record['男女の平均継続勤続年数_性別'].value[0].value['男_性別'].value;
      // [男][構成比] (男性人数 / 在籍者数) * 100
      params.record['男女の平均継続勤続年数_性別'].value[5].value['男_性別'].value =
        params.record['男女の平均継続勤続年数_性別'].value[1].value['男_性別'].value;
      // 男の年齢ヶ月合計
      const ageMonthTotalMan = filteredInfoTableValue
        .filter((row) => {
          // 性別が男で従業員区分コードが一致する
          return row.value['性別_個人情報'].value.split('：')[1] === '男';
        })
        .reduce((total, row) => {
          const month = Number(row.value['ヶ月_個人情報'].value);
          if (!month) return total;
          return total + month;
        }, 0);
      // 男の年齢合計
      const ageTotalMan = filteredInfoTableValue
        .filter((row) => {
          // 性別が男で従業員区分コードが一致する
          return row.value['性別_個人情報'].value.split('：')[1] === '男';
        })
        .reduce((total, row) => {
          const age = Number(row.value['年齢_個人情報'].value);
          if (!age) return total;
          return total + age;
        }, 0);
      // [男][平均年齢] ((年齢ヶ月の合計 / 12) + 年齢合計) / 男性人数
      params.record['男女の平均継続勤続年数_性別'].value[6].value['男_性別'].value =
        (ageMonthTotalMan / 12 + ageTotalMan) /
        params.record['男女の平均継続勤続年数_性別'].value[0].value['男_性別'].value;
      // 男の勤続ヶ月の合計
      const continuousServiceMonthTotalMan = filteredInfoTableValue
        .filter((row) => {
          // 性別が男で従業員区分コードが一致する
          return row.value['性別_個人情報'].value.split('：')[1] === '男';
        })
        .reduce((total, row) => {
          const month = Number(row.value['入社経過_月_就労'].value);
          if (!month) return total;
          return total + month;
        }, 0);
      // 男の勤続年の合計
      const continuousServiceYearTotalMan = filteredInfoTableValue
        .filter((row) => {
          // 性別が男で従業員区分コードが一致する
          return row.value['性別_個人情報'].value.split('：')[1] === '男';
        })
        .reduce((total, row) => {
          const year = Number(row.value['入社経過_年_就労'].value);
          if (!year) return total;
          return total + year;
        }, 0);
      // [平均勤続年数] ((勤続ヶ月の合計 / 12) + 勤続年合計) / 小計
      params.record['男女の平均継続勤続年数_性別'].value[7].value['男_性別'].value =
        (continuousServiceMonthTotalMan / 12 + continuousServiceYearTotalMan) /
        params.record['男女の平均継続勤続年数_性別'].value[0].value['男_性別'].value;

      // [女][男性] 0
      params.record['男女の平均継続勤続年数_性別'].value[0].value['女_性別'].value = '0';
      // [女][構成比] 0.0
      params.record['男女の平均継続勤続年数_性別'].value[1].value['女_性別'].value = '0.0';
      // [女][女性] 女性人数
      params.record['男女の平均継続勤続年数_性別'].value[2].value['女_性別'].value = filteredInfoTableValue.filter(
        (row) => {
          // 性別が男で従業員区分コードが一致する
          return row.value['性別_個人情報'].value.split('：')[1] === '女';
        }
      ).length;
      // [女][構成比] (女性人数 / 在籍者数) * 100
      params.record['男女の平均継続勤続年数_性別'].value[3].value['女_性別'].value =
        (params.record['男女の平均継続勤続年数_性別'].value[2].value['女_性別'].value / numberOfPeopleEnrolled) * 100;

      // [女][合計] 女性人数
      params.record['男女の平均継続勤続年数_性別'].value[4].value['女_性別'].value =
        params.record['男女の平均継続勤続年数_性別'].value[2].value['女_性別'].value;
      // [女][構成比] (女性人数 / 在籍者数) * 100
      params.record['男女の平均継続勤続年数_性別'].value[5].value['女_性別'].value =
        params.record['男女の平均継続勤続年数_性別'].value[3].value['女_性別'].value;
      // 女の年齢ヶ月合計
      const ageMonthTotalWoman = filteredInfoTableValue
        .filter((row) => {
          // 性別が女で従業員区分コードが一致する
          return row.value['性別_個人情報'].value.split('：')[1] === '女';
        })
        .reduce((total, row) => {
          const month = Number(row.value['ヶ月_個人情報'].value);
          if (!month) return total;
          return total + month;
        }, 0);
      // 女の年齢合計
      const ageTotalWoman = filteredInfoTableValue
        .filter((row) => {
          // 性別が女で従業員区分コードが一致する
          return row.value['性別_個人情報'].value.split('：')[1] === '女';
        })
        .reduce((total, row) => {
          const age = Number(row.value['年齢_個人情報'].value);
          if (!age) return total;
          return total + age;
        }, 0);
      // [女][平均年齢] ((年齢ヶ月の合計 / 12) + 年齢合計) / 女性人数
      params.record['男女の平均継続勤続年数_性別'].value[6].value['女_性別'].value =
        (ageMonthTotalWoman / 12 + ageTotalWoman) /
        params.record['男女の平均継続勤続年数_性別'].value[2].value['女_性別'].value;
      // 女の勤続ヶ月の合計
      const continuousServiceMonthTotalWoman = filteredInfoTableValue
        .filter((row) => {
          // 性別が女で従業員区分コードが一致する
          return row.value['性別_個人情報'].value.split('：')[1] === '女';
        })
        .reduce((total, row) => {
          const month = Number(row.value['入社経過_月_就労'].value);
          if (!month) return total;
          return total + month;
        }, 0);
      // 女の勤続年の合計
      const continuousServiceYearTotalWoman = filteredInfoTableValue
        .filter((row) => {
          // 性別が女で従業員区分コードが一致する
          return row.value['性別_個人情報'].value.split('：')[1] === '女';
        })
        .reduce((total, row) => {
          const year = Number(row.value['入社経過_年_就労'].value);
          if (!year) return total;
          return total + year;
        }, 0);
      // [女][平均勤続年数] ((勤続ヶ月の合計 / 12) + 勤続年合計) / 女性人数
      params.record['男女の平均継続勤続年数_性別'].value[7].value['女_性別'].value =
        (continuousServiceMonthTotalWoman / 12 + continuousServiceYearTotalWoman) /
        params.record['男女の平均継続勤続年数_性別'].value[2].value['女_性別'].value;

      // [男性][男性] 男性人数
      params.record['男女の平均継続勤続年数_性別'].value[0].value['男性_性別'].value =
        params.record['男女の平均継続勤続年数_性別'].value[0].value['男_性別'].value;

      // [男性][合計] 男性人数
      params.record['男女の平均継続勤続年数_性別'].value[4].value['男性_性別'].value =
        params.record['男女の平均継続勤続年数_性別'].value[0].value['男性_性別'].value;

      // [男性][平均年齢] ((年齢ヶ月の合計 / 12) + 年齢合計) / 男性人数
      params.record['男女の平均継続勤続年数_性別'].value[6].value['男性_性別'].value =
        params.record['男女の平均継続勤続年数_性別'].value[6].value['男_性別'].value;

      // [男性][平均勤続年数] ((勤続ヶ月の合計 / 12) + 勤続年合計) / 男性人数
      params.record['男女の平均継続勤続年数_性別'].value[7].value['男性_性別'].value =
        params.record['男女の平均継続勤続年数_性別'].value[7].value['男_性別'].value;

      // [構成比][構成比] (男性人数 / 在籍者数) * 100
      params.record['男女の平均継続勤続年数_性別'].value[1].value['構成比_男性_性別'].value =
        params.record['男女の平均継続勤続年数_性別'].value[1].value['男_性別'].value;
      params.record['男女の平均継続勤続年数_性別'].value[5].value['構成比_男性_性別'].value =
        params.record['男女の平均継続勤続年数_性別'].value[1].value['男_性別'].value;

      // [女性][女性] 女性人数
      params.record['男女の平均継続勤続年数_性別'].value[2].value['女性_性別'].value =
        params.record['男女の平均継続勤続年数_性別'].value[2].value['女_性別'].value;

      // [女性][合計] 女性人数
      params.record['男女の平均継続勤続年数_性別'].value[4].value['女性_性別'].value =
        params.record['男女の平均継続勤続年数_性別'].value[2].value['女性_性別'].value;

      // [女性][平均年齢] ((年齢ヶ月の合計 / 12) + 年齢合計) / 女性人数
      params.record['男女の平均継続勤続年数_性別'].value[6].value['女性_性別'].value =
        params.record['男女の平均継続勤続年数_性別'].value[6].value['女_性別'].value;

      // [女性][平均勤続年数] ((勤続ヶ月の合計 / 12) + 勤続年合計) / 女性人数
      params.record['男女の平均継続勤続年数_性別'].value[7].value['女性_性別'].value =
        params.record['男女の平均継続勤続年数_性別'].value[7].value['女_性別'].value;

      // [構成比][構成比] (女性人数 / 在籍者数) * 100
      params.record['男女の平均継続勤続年数_性別'].value[3].value['構成比_女性_性別'].value =
        params.record['男女の平均継続勤続年数_性別'].value[3].value['女_性別'].value;
      params.record['男女の平均継続勤続年数_性別'].value[5].value['構成比_女性_性別'].value =
        params.record['男女の平均継続勤続年数_性別'].value[3].value['女_性別'].value;

      // [総合計][合計] 男性人数 * 女性人数
      params.record['男女の平均継続勤続年数_性別'].value[4].value['総合計_性別'].value =
        params.record['男女の平均継続勤続年数_性別'].value[0].value['男性_性別'].value +
        params.record['男女の平均継続勤続年数_性別'].value[2].value['女性_性別'].value;

      // [構成比][構成比] 男性構成比 + 女性構成比
      params.record['男女の平均継続勤続年数_性別'].value[5].value['構成比_総合計_性別'].value =
        params.record['男女の平均継続勤続年数_性別'].value[1].value['構成比_男性_性別'].value +
        params.record['男女の平均継続勤続年数_性別'].value[3].value['構成比_女性_性別'].value;

      // 年齢ヶ月合計
      const ageMonthTotal = filteredInfoTableValue.reduce((total, row) => {
        const month = Number(row.value['ヶ月_個人情報'].value);
        if (!month) return total;
        return total + month;
      }, 0);
      // 年齢合計
      const ageTotal = filteredInfoTableValue.reduce((total, row) => {
        const age = Number(row.value['年齢_個人情報'].value);
        if (!age) return total;
        return total + age;
      }, 0);
      // [平均年齢][平均年齢] ((年齢ヶ月の合計 / 12) + 年齢合計) / 在籍者数
      params.record['男女の平均継続勤続年数_性別'].value[6].value['平均年齢_性別'].value =
        (ageMonthTotal / 12 + ageTotal) / numberOfPeopleEnrolled;

      // 男の勤続ヶ月の合計
      const continuousServiceMonthTotal = filteredInfoTableValue.reduce((total, row) => {
        const month = Number(row.value['入社経過_月_就労'].value);
        if (!month) return total;
        return total + month;
      }, 0);
      // 男の勤続年の合計
      const continuousServiceYearTotal = filteredInfoTableValue.reduce((total, row) => {
        const year = Number(row.value['入社経過_年_就労'].value);
        if (!year) return total;
        return total + year;
      }, 0);
      // [平均勤続年数] ((勤続ヶ月の合計 / 12) + 勤続年合計) / 在籍者数
      params.record['男女の平均継続勤続年数_性別'].value[7].value['平均勤続年数_性別'].value =
        (continuousServiceMonthTotal / 12 + continuousServiceYearTotal) / numberOfPeopleEnrolled;

      console.log(params);
      console.log(systemDefinitionMasterRecord);

      await kintone.api(kintone.api.url('/k/v1/record', true), 'PUT', params);
      location.reload();
    });

    return event;
  });
})();
